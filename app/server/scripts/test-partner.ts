/*
 * Test partner: a second learner, with its own anonymous identity and alias, for trying practice
 * on your own. It uses the real API and Socket.IO flow, exactly like a second browser would.
 *
 *   npm run partner                      wait in Random Mode until you tap "Find a partner"
 *   npm run partner -- --code ABC234     join your Friend Mode room instead
 *   npm run partner -- --role listener   ask for the Listener role in round 1 (default: talker)
 *   npm run partner -- --minutes 7       only match 7-minute rounds (default: any, 5 to 10)
 *   npm run partner -- --new             start as a brand-new identity (new alias)
 *   npm run partner -- --demo 2          act as demo user 2 (with npm run demo:start)
 *   npm run partner -- --url http://localhost:8787
 *
 * Once paired it taps Ready, plays its role with a few fictional lines, rates the debrief
 * 4 stars, and then waits for the next practice. Stop it with Ctrl+C.
 *
 * Random Mode only pairs learners who chose the same round length, so unless --minutes is given,
 * the partner keeps moving through 5 to 10 minutes until it meets you.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { io, type Socket } from 'socket.io-client';
import { MAX_MINUTES, MIN_MINUTES } from '../src/protocol.ts';
import type {
  IdentityResponse, Me, PracticeClientEvents, PracticeRole, PracticeServerEvents, PracticeState,
} from '../src/protocol.ts';
import type { DemoCredentials } from './demoFixtures.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const URL = (option('--url') ?? 'http://localhost:8787').replace(/\/$/, '');
const CODE = option('--code')?.toUpperCase();
const ROLE: PracticeRole = option('--role') === 'listener' ? 'listener' : 'talker';
const FIXED_MINUTES = option('--minutes') ? Number(option('--minutes')) : undefined;
const DEMO_USER = option('--demo') ? Number(option('--demo')) : undefined;

const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');
const TOKEN_FILE = path.join(dataDir, 'test-partner.json'); // Git ignores server/data/
const DWELL_MS = 1500; // how long to wait at each round length before trying the next

// Fictional lines for the scenario (a groupmate who missed two project meetings).
const LISTENER_LINES = [
  'Hey, I noticed you missed the last two meetings. Is now an okay time to talk?',
  'That sounds like a lot to carry. Thanks for telling me.',
  'Would it help if we looked at how to share the work this week?',
  'Take your time. I’m here if you want to talk more later.',
];
const TALKER_LINES = [
  'Hey. Yeah, sorry about the meetings. This week has been rough.',
  'I’ve just been really tired and behind on everything.',
  'Maybe. I think I just need a bit of space today.',
  'Thanks for checking in though. It helps.',
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (text: string) => console.log(`[${new Date().toLocaleTimeString()}] ${text}`);

async function api<T>(route: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${URL}${route}`, init);
  if (!res.ok) throw new Error(`${route} answered ${res.status}`);
  return (await res.json()) as T;
}

/** The partner's identity: a demo user, the saved one from last time, or a new anonymous one. */
async function identity(): Promise<{ token: string; me: Me }> {
  if (DEMO_USER) {
    const file = JSON.parse(fs.readFileSync(path.join(dataDir, 'demo-identities.json'), 'utf8')) as DemoCredentials;
    const user = file.users.find((u) => u.number === DEMO_USER);
    if (!user) throw new Error(`There is no demo user ${DEMO_USER}. Run npm run demo:seed first.`);
    return { token: user.token, me: await api<Me>('/api/me', { headers: { Authorization: `Bearer ${user.token}` } }) };
  }
  if (!args.includes('--new') && fs.existsSync(TOKEN_FILE)) {
    const { token } = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')) as { token: string };
    try {
      return { token, me: await api<Me>('/api/me', { headers: { Authorization: `Bearer ${token}` } }) };
    } catch {
      // This server doesn't know the saved token (e.g. another database): make a new identity.
    }
  }
  const created = await api<IdentityResponse>('/api/identity', { method: 'POST' });
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, `${JSON.stringify({ token: created.token }, null, 2)}\n`, { mode: 0o600 });
  return created;
}

async function main() {
  const { token, me } = await identity();
  log(`Test partner "${me.alias}" (${me.roundsDone} rounds done) connecting to ${URL}`);
  const socket: PracticeSocket = io(URL, { auth: { token }, transports: ['websocket'] });
  const emit = socket.timeout(10_000);
  let state: PracticeState | undefined;
  let searching = false;
  let readyFor = ''; // the phase and round we already tapped Ready for
  const replied = new Set<string>(); // "round:messageId" we already answered, or "round:open"
  let lineIndex = 0;
  const phase = () => state?.phase; // read fresh: the state handler changes it between awaits

  async function say(key: string, text: string) {
    if (replied.has(key)) return;
    replied.add(key);
    await sleep(2000 + Math.random() * 1500); // a human-ish pause
    if (phase() !== 'chat') return;
    const result = await emit.emitWithAck('practice:send', text).catch(() => null);
    log(result?.ok ? `Sent: ${text}` : `Message not sent: ${result?.message ?? 'no answer'}`);
  }

  /** Random Mode: try each round length in turn until someone is paired with us. */
  async function search() {
    if (searching) return;
    searching = true;
    state = undefined;
    const lengths = FIXED_MINUTES ? [FIXED_MINUTES] : Array.from({ length: MAX_MINUTES - MIN_MINUTES + 1 }, (_, i) => MIN_MINUTES + i);
    log(`Waiting in Random Mode as ${ROLE} (${FIXED_MINUTES ? `${FIXED_MINUTES}-minute` : `${MIN_MINUTES} to ${MAX_MINUTES}-minute`} rounds). Tap "Find a partner" in the app.`);
    try {
      while (socket.connected) {
        for (const minutes of lengths) {
          const found = await emit.emitWithAck('practice:find', { mode: 'random', minutes, role: ROLE, agreed: true });
          if (!found.ok) {
            log(`Could not search: ${found.message}`);
            await sleep(3000);
            continue;
          }
          if (phase() !== 'waiting') return; // paired straight away
          if (FIXED_MINUTES) return; // stay in the queue until someone comes
          await sleep(DWELL_MS);
          if (phase() !== 'waiting') return; // someone joined us
          const left = await emit.emitWithAck('practice:cancel');
          if (!left.ok) return; // a partner joined just as we were leaving
        }
      }
    } finally {
      searching = false;
    }
  }

  socket.on('connect', () => {
    if (CODE) {
      log(`Joining Friend Mode room ${CODE}…`);
      emit.emitWithAck('practice:join', CODE, true).then((r) => !r.ok && log(`Could not join: ${r.message}`));
    } else {
      void search();
    }
  });
  socket.on('connect_error', (err) => log(`Can't connect: ${err.message}. Is the app running (npm run dev)?`));
  socket.on('disconnect', () => log('Disconnected. Retrying…'));

  socket.on('practice:state', (next) => {
    const before = state;
    state = next;
    if (next.phase === 'waiting') return;
    if (before?.phase !== next.phase || before?.round !== next.round) {
      if (next.phase === 'preview') log(`Paired with "${next.partner}" (${next.minutes}-minute rounds).`);
      if (next.phase === 'chat') log(`Round ${next.round}: I'm the ${next.role}.`);
      if (next.phase === 'swap') log('Round 1 done. Swapping roles.');
      if (next.phase === 'paused') log('Practice paused.');
    }

    if (['preview', 'swap', 'paused'].includes(next.phase) && !next.ready && readyFor !== `${next.phase}:${next.round}`) {
      readyFor = `${next.phase}:${next.round}`;
      void sleep(1500).then(() => emit.emitWithAck('practice:ready')).then((r) => r.ok ? log('Ready.') : log(`Ready refused: ${r.message}`));
    }

    if (next.phase === 'chat' && !next.warning) {
      const lines = next.role === 'listener' ? LISTENER_LINES : TALKER_LINES;
      const last = next.messages.at(-1);
      if (next.messages.length === 0 && next.role === 'listener') {
        lineIndex = 0;
        void say(`${next.round}:open`, lines[lineIndex++]);
      } else if (last && last.role !== next.role) {
        if (next.messages.length <= 1) lineIndex = 0;
        void say(`${next.round}:${last.id}`, lines[Math.min(lineIndex++, lines.length - 1)]);
      }
    }

    if (next.phase === 'ended' && before?.phase !== 'ended') {
      log(`Practice ended: ${next.endReason}.`);
      readyFor = '';
      replied.clear();
      void (async () => {
        if (next.endReason === 'completed') {
          await sleep(1000);
          const rated = await emit.emitWithAck('practice:rate', 4).catch(() => null);
          if (rated?.ok) log('Rated the debrief 4 stars.');
        }
        if (CODE) {
          log('Friend Mode practice finished. Stopping.');
          socket.disconnect();
          return;
        }
        await sleep(2000);
        void search();
      })();
    }
  });

  process.on('SIGINT', () => {
    log('Stopping the test partner.');
    socket.disconnect();
    process.exit(0);
  });
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
