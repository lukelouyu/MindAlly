/*
 * Completed rounds: each finished round is saved once, with a session ID separate from the room
 * code, and both learners' counts go up in the same transaction. Interrupted rounds never count,
 * and the records outlive a server restart without any chat text in the file.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findUserById, listCompletedRounds, openDb, recordCompletedRound, type Db } from '../src/db.ts';
import { createIdentity, findUserByToken } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import type { PracticeClientEvents, PracticeServerEvents, PracticeSetup, PracticeState } from '../src/protocol.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;
const SETUP: PracticeSetup = { mode: 'friend', minutes: 5, role: 'listener', agreed: true };
const ROUND_MS = 600;
const CHAT_LINE = 'Fictional line about feeling tired before exams.';

let dir: string;
let file: string;
let db: Db;
let running: ReturnType<typeof createMindAllyServer> | null;
let sockets: PracticeSocket[];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindally-rounds-'));
  file = path.join(dir, 'rounds.sqlite'); // a real file, so the restart test can reopen it
  db = openDb(file);
  running = null;
  sockets = [];
});

afterEach(async () => {
  await stopServer();
  try {
    db.close();
  } catch {
    // already closed by the restart test
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

async function stopServer() {
  for (const socket of sockets.splice(0)) socket.disconnect();
  if (running) await running.io.close();
  running = null;
}

async function startServer() {
  running = createMindAllyServer(db, { roundMs: ROUND_MS }); // no AI
  await new Promise<void>((resolve) => running!.server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
}

async function learner(url: string) {
  const { token, user } = createIdentity(db);
  const socket: PracticeSocket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
  // For every state update: how many rounds were already saved when it arrived.
  const current: { state?: PracticeState; savedWhenSeen: Partial<Record<string, number>> } = { savedWhenSeen: {} };
  sockets.push(socket);
  socket.on('practice:state', (state) => {
    current.state = state;
    current.savedWhenSeen[state.phase] ??= listCompletedRounds(db).length;
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect_error', reject);
    socket.once('connect', resolve);
  });
  return { socket, timed: socket.timeout(1500), current, token, id: user.id };
}

/** Opens a Friend room (a listens first), joins it, and starts round 1. */
async function startPractice(url: string) {
  const [a, b] = await Promise.all([learner(url), learner(url)]);
  await a.timed.emitWithAck('practice:create', SETUP);
  await b.timed.emitWithAck('practice:join', a.current.state!.code, true);
  await readyBoth(a, b, 'preview');
  return { a, b };
}

async function readyBoth(a: Awaited<ReturnType<typeof learner>>, b: typeof a, phase: 'preview' | 'swap') {
  await vi.waitFor(() => expect(a.current.state?.phase).toBe(phase), { timeout: 3000 });
  await a.timed.emitWithAck('practice:ready');
  await b.timed.emitWithAck('practice:ready');
  await vi.waitFor(() => expect(a.current.state?.phase).toBe('chat'));
}

describe('completed rounds', () => {
  it('saves round 1 for both learners before announcing the role swap', async () => {
    const url = await startServer();
    const { a, b } = await startPractice(url);
    const code = a.current.state!.code;
    await vi.waitFor(() => expect(b.current.state?.phase).toBe('swap'), { timeout: 3000 });

    const rounds = listCompletedRounds(db);
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ round: 1, listenerId: a.id, talkerId: b.id });
    expect(rounds[0].sessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(rounds[0].sessionId).not.toBe(code);
    expect(new Date(rounds[0].completedAt).getTime()).toBeGreaterThan(Date.now() - 10_000);
    expect(a.current.savedWhenSeen.swap).toBe(1); // the swap update came after the save
    expect(b.current.savedWhenSeen.swap).toBe(1);
    expect(findUserById(db, a.id)).toMatchObject({ roundsDone: 1, pointsBase: 60 });
    expect(findUserById(db, b.id)).toMatchObject({ roundsDone: 1, pointsBase: 60 });
  });

  it('saves round 2 in the same session with the roles swapped, then ends the practice', async () => {
    const url = await startServer();
    const { a, b } = await startPractice(url);
    await readyBoth(a, b, 'swap');
    await vi.waitFor(() => expect(b.current.state).toMatchObject({ phase: 'ended', endReason: 'completed' }), { timeout: 3000 });

    const rounds = listCompletedRounds(db);
    expect(rounds.map((r) => r.round)).toEqual([1, 2]);
    expect(rounds[1].sessionId).toBe(rounds[0].sessionId);
    expect(rounds[1]).toMatchObject({ listenerId: b.id, talkerId: a.id });
    expect(b.current.savedWhenSeen.ended).toBe(2);
    for (const id of [a.id, b.id]) expect(findUserById(db, id)).toMatchObject({ roundsDone: 2, pointsBase: 60 }); // points unchanged
  });

  it('ignores a repeated save of the same round: counts stay as after the first', () => {
    const a = createIdentity(db).user;
    const b = createIdentity(db).user;
    const round = { sessionId: 'session-1', round: 1 as const, listenerId: a.id, talkerId: b.id };
    expect(recordCompletedRound(db, round)).toBe(true);
    expect(recordCompletedRound(db, round)).toBe(false);
    expect(recordCompletedRound(db, { ...round, listenerId: b.id, talkerId: a.id })).toBe(false); // same round, other roles
    expect(listCompletedRounds(db)).toHaveLength(1);
    expect(findUserById(db, a.id)?.roundsDone).toBe(1);
    expect(findUserById(db, b.id)?.roundsDone).toBe(1);
    expect(recordCompletedRound(db, { ...round, round: 2 })).toBe(true); // the next round still counts
    expect(findUserById(db, a.id)?.roundsDone).toBe(2);
  });

  it('does not count a declined round or one cut short by a disconnect', async () => {
    const url = await startServer();
    // Declined during round 1.
    const first = await startPractice(url);
    first.a.socket.emit('practice:decline');
    await vi.waitFor(() => expect(first.b.current.state).toMatchObject({ phase: 'ended', endReason: 'declined' }));
    // Disconnected during round 2, after round 1 was completed.
    const second = await startPractice(url);
    await readyBoth(second.a, second.b, 'swap');
    second.b.socket.disconnect();
    await vi.waitFor(() => expect(second.a.current.state).toMatchObject({ phase: 'ended', endReason: 'disconnected' }));

    await new Promise((resolve) => setTimeout(resolve, ROUND_MS + 300)); // past when the timers would have fired
    expect(listCompletedRounds(db)).toHaveLength(1); // only the second pair's round 1
    expect(findUserById(db, first.a.id)?.roundsDone).toBe(0);
    expect(findUserById(db, first.b.id)?.roundsDone).toBe(0);
    expect(findUserById(db, second.a.id)?.roundsDone).toBe(1);
    expect(findUserById(db, second.b.id)?.roundsDone).toBe(1);
  });

  it('keeps the records and counts after a server restart, with no chat text in the file', async () => {
    const url = await startServer();
    const { a, b } = await startPractice(url);
    expect(await b.timed.emitWithAck('practice:send', CHAT_LINE)).toMatchObject({ ok: true }); // b talks in round 1
    await readyBoth(a, b, 'swap');
    await vi.waitFor(() => expect(a.current.state).toMatchObject({ phase: 'ended', endReason: 'completed' }), { timeout: 3000 });

    await stopServer();
    db.close();
    db = openDb(file); // "restart": a fresh connection to the same file
    await startServer();

    expect(listCompletedRounds(db)).toHaveLength(2);
    expect(findUserByToken(db, a.token)?.roundsDone).toBe(2);
    expect(findUserByToken(db, b.token)?.roundsDone).toBe(2);
    for (const name of fs.readdirSync(dir)) {
      expect(fs.readFileSync(path.join(dir, name)).includes(CHAT_LINE)).toBe(false);
    }
  });
});
