/*
 * Friend Mode room codes: only the right code, while the room is still open and has a free seat,
 * lets a second learner in. Exactly one of two learners racing for the last seat gets it.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import type { PracticeClientEvents, PracticeServerEvents, PracticeSetup, PracticeState } from '../src/protocol.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;
const SETUP: PracticeSetup = { mode: 'friend', minutes: 5, role: 'listener', agreed: true };
const IDLE_MS = 1500; // a waiting room closes after this long (the app uses 15 minutes)

let db: Db;
let running: ReturnType<typeof createMindAllyServer>;
let sockets: PracticeSocket[];
let url: string;

beforeEach(async () => {
  db = openDb(':memory:');
  sockets = [];
  running = createMindAllyServer(db, { roundMs: 5000, idleMs: IDLE_MS }); // no AI
  await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const socket of sockets) socket.disconnect();
  await running.io.close();
  db.close();
});

async function learner() {
  const { token, user } = createIdentity(db);
  const socket: PracticeSocket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
  const current: { state?: PracticeState } = {};
  sockets.push(socket);
  socket.on('practice:state', (state) => {
    current.state = state;
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect_error', reject);
    socket.once('connect', resolve);
  });
  return { socket: socket.timeout(1500), current, alias: user.alias };
}

async function hostRoom() {
  const host = await learner();
  expect(await host.socket.emitWithAck('practice:create', SETUP)).toMatchObject({ ok: true });
  return { host, code: host.current.state!.code };
}

describe('Friend Mode room codes', () => {
  it('rejects a wrong code and a malformed code, and the host keeps waiting', async () => {
    const { host, code } = await hostRoom();
    const guest = await learner();
    const wrong = code === 'ABCDEF' ? 'ABCDEG' : 'ABCDEF';
    expect(await guest.socket.emitWithAck('practice:join', wrong, true)).toMatchObject({ ok: false, message: expect.stringMatching(/unavailable/) });
    await new Promise((resolve) => setTimeout(resolve, 800)); // past the join cooldown
    expect(await guest.socket.emitWithAck('practice:join', 'abc', true)).toMatchObject({ ok: false });
    expect(host.current.state).toMatchObject({ phase: 'waiting', partner: null });
    expect(guest.current.state).toBeUndefined(); // never seated anywhere
  });

  it('rejects a code once its waiting room has expired', async () => {
    const { host, code } = await hostRoom();
    await vi.waitFor(() => expect(host.current.state).toMatchObject({ phase: 'ended', endReason: 'expired' }), { timeout: IDLE_MS + 1000 });
    const guest = await learner();
    expect(await guest.socket.emitWithAck('practice:join', code, true)).toMatchObject({ ok: false, message: expect.stringMatching(/unavailable/) });
    expect(guest.current.state).toBeUndefined();
  });

  it('turns away a third learner and leaves the pair untouched', async () => {
    const { host, code } = await hostRoom();
    const guest = await learner();
    const third = await learner();
    expect(await guest.socket.emitWithAck('practice:join', code, true)).toMatchObject({ ok: true });
    expect(await third.socket.emitWithAck('practice:join', code, true)).toMatchObject({ ok: false, message: expect.stringMatching(/unavailable/) });
    await vi.waitFor(() => expect(guest.current.state?.phase).toBe('preview'));
    expect(host.current.state).toMatchObject({ phase: 'preview', partner: guest.alias, code });
    expect(guest.current.state).toMatchObject({ phase: 'preview', partner: host.alias, code });
    expect(third.current.state).toBeUndefined();
    expect(await third.socket.emitWithAck('practice:create', SETUP)).toMatchObject({ ok: true }); // still free to open their own room
  });

  it('gives the last seat to exactly one of two learners joining at the same moment', async () => {
    const { host, code } = await hostRoom();
    const [first, second] = await Promise.all([learner(), learner()]);
    const results = await Promise.all([
      first.socket.emitWithAck('practice:join', code, true),
      second.socket.emitWithAck('practice:join', code, true),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const [winner, loser] = results[0].ok ? [first, second] : [second, first];
    await vi.waitFor(() => expect(winner.current.state?.phase).toBe('preview'));
    expect(host.current.state).toMatchObject({ phase: 'preview', partner: winner.alias });
    expect(loser.current.state).toBeUndefined();
  });
});
