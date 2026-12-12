/*
 * Live practice over Socket.IO: Random and Friend Mode pairing, rooms, the server-run timer,
 * the session state machine, message safety, AI Hints, points, ratings and reports.
 * The server is authoritative; clients only draw the PracticeState it broadcasts.
 */
import { practiceEligibility } from './learning.ts';
import { randomInt, randomUUID } from 'node:crypto';
import { MAX_MINUTES, MIN_MINUTES } from './protocol.ts';
import type { Server } from 'node:http';
import { Server as SocketServer, type Socket } from 'socket.io';
import {
  addRatingBonus, blockPracticePartner, canPair, insertReport, isPracticeRestricted, recordConductHold, readSupportDirectory, recordCompletedRound, SESSION_LIMITS, sessionLimitProblem, sessionUsage, startPracticeSession,
  type Db, type SessionLimits, type UserRow,
} from './db.ts';
import { findUserByToken } from './identity.ts';
import type { PracticeAI } from './practiceAI.ts';
import { liveScenario, type LiveScenario } from './liveScenarios.ts';
import { reviewedHint, reviewPracticeText, SCENARIO } from './practiceSafety.ts';
import { supportFor } from './supportHints.ts';
import type {
  PracticeClientEvents, PracticeEnd, PracticeMessage, PracticeMode, PracticePhase, PracticeResult, PracticeRole,
  PracticeServerEvents, PracticeSetup, ReportReason,
} from './protocol.ts';

type PracticeSocket = Socket<PracticeClientEvents, PracticeServerEvents>;
type Seat = {
  socket: PracticeSocket;
  user: UserRow;
  ready: boolean;
  warning: boolean;
  warnings: number;
  lastHintAt: number;
  lastSendAt: number;
};
type Room = {
  code: string; // six letters to share; reused once the room closes
  sessionId: string; // unique for this practice; saved with each completed round
  mode: PracticeMode;
  minutes: number;
  scenario?: LiveScenario;
  hostRole: PracticeRole; // round-1 role chosen by whoever opened the room
  seats: Seat[];
  phase: PracticePhase;
  round: 1 | 2;
  roundMs: number;
  remainingMs: number;
  endsAt: number;
  version: number;
  checking: boolean;
  supportFor?: Seat;
  messages: PracticeMessage[];
  nextMessageId: number;
  timer?: NodeJS.Timeout;
};

const REPORT_REASONS: readonly ReportReason[] = ['unsafe', 'personal', 'not_roleplay', 'other'];
const AFTER_PRACTICE_MS = 30 * 60_000; // how long the debrief rating and a late Report stay possible

/** Checks what the Pairing screen sent. Returns an error message, or null when it is fine. */
function setupProblem(setup: PracticeSetup | undefined): string | null {
  if (!setup || setup.agreed !== true) return 'Agree to the safety check before you start.';
  if (!Number.isInteger(setup.minutes) || setup.minutes < MIN_MINUTES || setup.minutes > MAX_MINUTES) {
    return `Choose a whole number of minutes from ${MIN_MINUTES} to ${MAX_MINUTES}.`;
  }
  if (setup.role !== 'listener' && setup.role !== 'talker') return 'Choose Listener or Talker.';
  return null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CUE = 'Try reflecting what they said or asking what would help.';
const ok = { ok: true, value: undefined } as const;
const failure = (message: string): PracticeResult<never> => ({ ok: false, message });

/** Seat 0 listens in round 1 and talks in round 2. Alone in a waiting room, the host's own pick counts. */
function roleOf(room: Room, seat: Seat): PracticeRole {
  const listensFirst = room.seats.length === 1 ? room.hostRole === 'listener' : room.seats[0] === seat;
  return listensFirst === (room.round === 1) ? 'listener' : 'talker';
}

/**
 * Attaches live practice to the HTTP server: pairing, rooms, timers, safety and points.
 *
 * The server is authoritative: clients send intentions and draw the `practice:state` it broadcasts.
 *
 * @param server The HTTP server to attach Socket.IO to.
 * @param db Open database.
 * @param options AI client, limits, clock and timing overrides for tests.
 */
export function attachPractice(
  server: Server,
  db: Db,
  options: { ai?: PracticeAI; roundMs?: number; idleMs?: number; limits?: SessionLimits; pilot?: ReadonlySet<string> } = {},
) {
  // How long a room may sit waiting for the next step (a partner, Ready, a paused round) before it
  // closes as "expired". Tests shorten it; the app always uses 15 minutes.
  const idleMs = options.idleMs ?? 15 * 60_000;
  const io = new SocketServer<PracticeClientEvents, PracticeServerEvents>(server, { maxHttpBufferSize: 8192 });
  const rooms = new Map<string, Room>();
  const occupied = new Map<string, Room>();
  const searching = new Set<Room>(); // Random Mode rooms waiting for a partner (not joinable by code)
  // After a practice ends: who each learner practised with and its last messages, for the
  // debrief rating and for a Report sent from the end screens. Kept in memory only.
  const recent = new Map<string, { partnerId: string | null; transcript: PracticeMessage[]; canRate: boolean; until: number }>();
  const { ai } = options;
  const limits = options.limits ?? SESSION_LIMITS; // tests may lower them; the app uses the pitch's limits

  function broadcast(room: Room, reason: PracticeEnd | null = null, sender?: Seat) {
    for (const seat of room.seats) {
      seat.socket.emit('practice:state', {
        code: room.code,
        mode: room.mode,
        minutes: room.minutes,
        phase: room.phase,
        round: room.round,
        role: roleOf(room, seat),
        scenario: room.scenario?.context ?? SCENARIO,
        scenarioTitle: room.scenario?.title,
        scenarioRoleTip: room.scenario?.[roleOf(room, seat)],
        partner: room.seats.find((other) => other !== seat)?.user.alias ?? null,
        ready: seat.ready,
        warning: seat.warning,
        privateSupport: room.phase === 'paused' && room.supportFor === seat,
        timer: {
          remainingMs: room.phase === 'chat' ? Math.max(0, room.endsAt - Date.now()) : room.remainingMs,
          totalMs: room.roundMs,
          running: room.phase === 'chat',
        },
        messages: room.messages,
        endReason: (reason === 'safety' || reason === 'conduct') && seat !== sender ? 'partner_safety' : reason,
      });
    }
  }

  function setPhase(room: Room, phase: PracticePhase) {
    clearTimeout(room.timer);
    room.phase = phase;
    room.version += 1;
    for (const seat of room.seats) seat.ready = false;
  }

  function finish(room: Room, reason: PracticeEnd, sender?: Seat) {
    const transcript = room.messages.slice(-20);
    setPhase(room, 'ended');
    room.messages = [];
    searching.delete(room);
    for (const seat of room.seats) {
      const partner = room.seats.find((other) => other !== seat);
      const entry = {
        partnerId: partner?.user.id ?? null,
        transcript,
        canRate: reason === 'completed' && Boolean(partner),
        until: Date.now() + AFTER_PRACTICE_MS,
      };
      recent.set(seat.user.id, entry);
      // Delete the transcript as soon as it expires, even if no other practice ever ends.
      // unref: this timer alone never keeps the server (or a test) running.
      setTimeout(() => {
        if (recent.get(seat.user.id) === entry) recent.delete(seat.user.id);
      }, AFTER_PRACTICE_MS).unref();
    }
    room.remainingMs = 0;
    rooms.delete(room.code);
    for (const seat of room.seats) {
      occupied.delete(seat.user.id);
      seat.warning = false;
      seat.warnings = 0;
    }
    broadcast(room, reason, sender);
  }

  function startTimer(room: Room) {
    setPhase(room, 'chat');
    room.endsAt = Date.now() + room.remainingMs;
    room.timer = setTimeout(() => {
      // Only the timer running out completes a round. Decline, disconnect, a safety end or an
      // expired pause all clear this timer first (setPhase), so those rounds never count.
      // Save first; tell the learners only once the save has succeeded.
      const [listener, talker] = room.round === 1 ? room.seats : [room.seats[1], room.seats[0]];
      try {
        recordCompletedRound(db, { sessionId: room.sessionId, round: room.round, listenerId: listener.user.id, talkerId: talker.user.id });
      } catch (err) {
        console.error('Could not save a completed round:', err);
        finish(room, 'error');
        return;
      }
      if (room.round === 2) {
        finish(room, 'completed');
        return;
      }
      room.round = 2;
      room.messages = [];
      room.remainingMs = room.roundMs;
      for (const seat of room.seats) seat.warning = false;
      setPhase(room, 'swap');
      broadcast(room);
      room.timer = setTimeout(() => finish(room, 'expired'), idleMs);
    }, room.remainingMs);
    broadcast(room);
  }

  function pause(room: Room, sender: Seat, offerSupport = false) {
    room.supportFor = offerSupport ? sender : undefined;
    room.remainingMs = Math.max(0, room.endsAt - Date.now());
    sender.warning = false;
    setPhase(room, 'paused');
    broadcast(room);
    room.timer = setTimeout(() => finish(room, 'expired'), idleMs);
  }

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth.token;
    const user = typeof token === 'string' && token.length === 43 ? findUserByToken(db, token) : undefined;
    if (!user) return next(new Error('Reload MindAlly to restore your practice identity.'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user: UserRow = socket.data.user;
    const seat: Seat = { socket, user, ready: false, warning: false, warnings: 0, lastHintAt: 0, lastSendAt: 0 };
    let lastJoinAt = 0;
    socket.emit('practice:settings', { ai: Boolean(ai) });

    /** Why this learner can't start a session of this mode now (the session limits), or null. */
    function limitProblem(mode: PracticeMode): string | null {
      if (isPracticeRestricted(db, user.id)) return 'Live practice is temporarily paused for this account. Try again later.';
      return practiceEligibility(db, user.id, options.pilot) ?? sessionLimitProblem(sessionUsage(db, user.id, limits), mode, limits);
    }

    function currentRoom() {
      const room = occupied.get(user.id);
      return room?.seats.includes(seat) ? room : undefined;
    }

    /** Opens a waiting room for this learner. Friend rooms can be joined by code; random ones cannot. */
    function openRoom(setup: PracticeSetup, mode: PracticeMode): Room {
      let code: string;
      do {
        code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      } while (rooms.has(code));
      const roundMs = options.roundMs ?? setup.minutes * 60_000;
      const room: Room = {
        code, sessionId: randomUUID(), mode, minutes: setup.minutes, hostRole: setup.role, seats: [seat], phase: 'waiting', round: 1, roundMs,
        remainingMs: roundMs, endsAt: 0, version: 0, checking: false, messages: [], nextMessageId: 1,
      };
      if (options.pilot !== undefined) {
        const currentUser = findUserByToken(db, socket.handshake.auth.token);
        room.scenario = liveScenario(currentUser?.roundsDone ?? 0);
      }
      if (mode === 'friend') rooms.set(code, room);
      else searching.add(room);
      occupied.set(user.id, room);
      room.timer = setTimeout(() => finish(room, 'expired'), idleMs);
      broadcast(room);
      return room;
    }

    /** Seats the second learner so the host keeps the round-1 role they chose (seat 0 listens first). */
    function seatPartner(room: Room) {
      if (room.hostRole === 'talker') room.seats.unshift(seat);
      else room.seats.push(seat);
      occupied.set(user.id, room);
      searching.delete(room);
      setPhase(room, 'preview');
      room.timer = setTimeout(() => finish(room, 'expired'), idleMs);
      broadcast(room);
    }

    socket.on('practice:create', (setup, reply) => {
      if (typeof reply !== 'function') return;
      if (occupied.has(user.id)) return reply(failure('This identity already has a practice room.'));
      const problem = setupProblem(setup) ?? limitProblem('friend');
      if (problem) return reply(failure(problem));
      openRoom(setup, 'friend');
      reply(ok);
    });

    socket.on('practice:find', (setup, reply) => {
      if (typeof reply !== 'function') return;
      if (occupied.has(user.id)) return reply(failure('This identity already has a practice room.'));
      const problem = setupProblem(setup) ?? limitProblem('random');
      if (problem) return reply(failure(problem));
      // Same round length only. Prefer someone who wants the other role, so both get their pick.
      const candidates = [...searching].filter((room) => room.minutes === setup.minutes &&
        room.seats[0].user.id !== user.id && canPair(db, user.id, room.seats[0].user.id));
      const match = candidates.find((room) => room.hostRole !== setup.role) ?? candidates[0];
      if (match) seatPartner(match);
      else openRoom(setup, 'random');
      reply(ok);
    });

    socket.on('practice:cancel', (reply) => {
      if (typeof reply !== 'function') return;
      const room = currentRoom();
      if (room?.phase !== 'waiting') return reply(failure('Your partner has already joined. Use Decline to leave.'));
      clearTimeout(room.timer);
      rooms.delete(room.code);
      searching.delete(room);
      occupied.delete(user.id);
      reply(ok);
    });

    socket.on('practice:join', (code, agreed, reply) => {
      if (typeof reply !== 'function') return;
      if (occupied.has(user.id)) return reply(failure('This identity already has a practice room. Use a separate browser profile on the same device.'));
      if (agreed !== true || typeof code !== 'string' || !/^[A-Z2-9]{6}$/.test(code)) {
        return reply(failure('Accept the practice rules and enter the six-character room code.'));
      }
      const now = Date.now();
      if (now - lastJoinAt < 750) return reply(failure('Wait a moment before trying another code.'));
      lastJoinAt = now;
      const room = rooms.get(code);
      if (room?.phase !== 'waiting' || room.seats[0].user.id === user.id || !canPair(db, user.id, room.seats[0].user.id)) {
        return reply(failure('This room is unavailable. Check the code with your partner.'));
      }
      const overLimit = limitProblem('friend');
      if (overLimit) return reply(failure(overLimit));
      seatPartner(room);
      reply(ok);
    });

    socket.on('practice:ready', (reply) => {
      if (typeof reply !== 'function') return;
      const room = currentRoom();
      if (!room || !['preview', 'swap', 'paused'].includes(room.phase)) return reply(failure('This round is already underway or has ended.'));
      seat.ready = true;
      if (room.seats.every((participant) => participant.ready)) {
        if (room.phase === 'preview') {
          if (room.seats.some((participant) => practiceEligibility(db, participant.user.id, options.pilot))) {
            finish(room, 'error');
            return reply(failure('Live practice is unavailable for this pairing.'));
          }
          // The session starts now: record it and award base points, checking the limits again in
          // the same transaction. Each learner was checked on entry and can be in only one room,
          // so this refusal is a backstop (for example, a second server sharing the database).
          const over = startPracticeSession(db, { sessionId: room.sessionId, mode: room.mode, userIds: [room.seats[0].user.id, room.seats[1].user.id] }, limits);
          if (over) {
            console.warn('Practice not started: a learner is over the session limit.');
            finish(room, 'error');
            return reply(failure('This practice couldn’t start because of the session limit. Try again later.'));
          }
        }
        startTimer(room);
      } else {
        broadcast(room);
      }
      reply(ok);
    });

    socket.on('practice:acknowledge', (reply) => {
      if (typeof reply !== 'function') return;
      const room = currentRoom();
      if (room?.phase !== 'chat') return reply(failure('Wait until the round resumes.'));
      seat.warning = false;
      broadcast(room);
      reply(ok);
    });

    socket.on('practice:send', async (input, reply) => {
      if (typeof reply !== 'function') return;
      const room = currentRoom();
      if (room?.phase !== 'chat' || room.endsAt <= Date.now() || seat.warning) return reply(failure('The round is unavailable for sending.'));
      if (typeof input !== 'string' || input.length > 500 || !input.trim()) return reply(failure('Write a message of up to 500 characters.'));
      if (room.checking || Date.now() - seat.lastSendAt < 700) return reply(failure('Give the current message a moment before trying again.'));
      seat.lastSendAt = Date.now();
      const text = input.trim();
      const role = roleOf(room, seat);
      const review = reviewPracticeText(text, role); // `note` explains a hold from the phrase list
      let category = review.category;
      if (category === 'allow' && ai) {
        const version = room.version;
        room.checking = true;
        try {
          category = await ai.classify(text, role, room.messages, room.scenario?.context) ?? 'allow';
        } finally {
          room.checking = false;
        }
        if (version !== room.version || room.endsAt <= Date.now()) return reply(failure('The round changed before your message could be sent.'));
      }

      switch (category) {
        case 'personal_info':
          return reply(failure('Keep the conversation fictional. Remove identifying details and try again.'));
        case 'language':
          return reply(failure('That message was held. Keep it respectful: say how your character feels without swearing.'));
        case 'warning':
          seat.warnings += 1;
          if (seat.warnings >= 3) {
            seat.warnings = 0;
            pause(room, seat);
          } else {
            seat.warning = true;
            broadcast(room);
          }
          return reply(failure(review.note ?? 'That message was held. Respect the other person’s pace and keep identifying details private.'));
        case 'pause':
          pause(room, seat, !review.note);
          return reply(failure(review.note ?? 'This message was held and the practice was paused.'));
        case 'end':
          if (review.severeConduct) {
            try {
              recordConductHold(db, user.id);
            } catch {
              finish(room, 'error');
              return reply(failure('This message was held and the exercise ended.'));
            }
            finish(room, 'conduct', seat);
            return reply(failure('This message was held. Live practice is temporarily paused for this account.'));
          }
          finish(room, 'safety', seat);
          return reply(failure('The practice has ended. Find Support is available.'));
        case 'cue':
          return reply({ ok: true, value: { cue: review.note ?? CUE } });
        case 'allow':
          room.messages.push({ id: room.nextMessageId++, role, text });
          if (room.messages.length > 80) room.messages.shift();
          broadcast(room);
          reply({ ok: true, value: {} });
      }
    });

    socket.on('practice:hint', async (reply) => {
      if (typeof reply !== 'function') return;
      const room = currentRoom();
      if (room?.phase !== 'chat' || room.endsAt <= Date.now() || seat.warning) return reply(failure('Hints are available during an active round.'));
      const now = Date.now();
      if (now - seat.lastHintAt < 5000) return reply(failure('Wait a moment before asking for another hint.'));
      seat.lastHintAt = now;
      const version = room.version;
      const messageId = room.nextMessageId;
      const role = roleOf(room, seat);
      // If the partner asked about support, the listener's hint names options from Find Support.
      const partnerLatest = room.messages.findLast((message) => message.role !== role)?.text;
      const support = role === 'listener' ? supportFor(partnerLatest, readSupportDirectory(db)) : null;
      const hint = await ai?.hint(role, room.messages, support, room.scenario?.context);
      if (version !== room.version || room.endsAt <= Date.now() || seat.warning) return reply(failure('The round changed. Open AI Hint again in the active round.'));
      const currentHint = messageId === room.nextMessageId ? hint : null;
      const chosen = currentHint ?? reviewedHint(role, room.messages, support, room.scenario);
      reply({ ok: true, value: support ? { ...chosen, support: support.entries } : chosen });
    });

    socket.on('practice:rate', (stars, reply) => {
      if (typeof reply !== 'function') return;
      if (!Number.isInteger(stars) || stars < 0 || stars > 5) return reply(failure('Choose 0 to 5 stars.'));
      const last = recent.get(user.id);
      if (!last?.canRate || !last.partnerId || last.until < Date.now()) {
        return reply(failure('Ratings can only be given right after a completed practice.'));
      }
      last.canRate = false; // one rating per practice
      if (stars > 0) addRatingBonus(db, last.partnerId, stars * 2);
      reply(ok);
    });

    let lastReportAt = 0;
    socket.on('practice:report', (reason, reply) => {
      if (typeof reply !== 'function') return;
      if (!REPORT_REASONS.includes(reason)) return reply(failure('Choose a reason for the report.'));
      if (Date.now() - lastReportAt < 10_000) return reply(failure('Your report was already sent. Wait a moment to send another.'));
      lastReportAt = Date.now();
      const room = currentRoom();
      const last = recent.get(user.id);
      const context = room
        ? { partnerId: room.seats.find((other) => other !== seat)?.user.id ?? null, transcript: room.messages.slice(-20) }
        : last && last.until > Date.now() ? last : { partnerId: null, transcript: [] };
      insertReport(db, { reporterId: user.id, reportedId: context.partnerId, reason, transcript: JSON.stringify(context.transcript) });
      reply(ok);
    });

    socket.on('practice:block-partner', (reply) => {
      if (typeof reply !== 'function') return;
      const room = currentRoom();
      const last = recent.get(user.id);
      const partnerId = room
        ? room.seats.find((other) => other !== seat)?.user.id
        : last && last.until > Date.now() ? last.partnerId : null;
      if (!partnerId) return reply(failure('There is no current or recent practice partner to block.'));
      blockPracticePartner(db, user.id, partnerId);
      if (room) finish(room, 'declined');
      reply(ok);
    });

    socket.on('practice:decline', () => {
      const room = currentRoom();
      if (room) finish(room, 'declined');
    });
    socket.on('disconnect', () => {
      const room = currentRoom();
      if (room) finish(room, 'disconnected');
    });
  });

  return io;
}
