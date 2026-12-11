/*
 * Session limits from the pitch (slide 15): at most 5 practice sessions in any 5 hours, at most 2
 * of them in Friend Mode. A session counts (and earns its 60 base points) when both learners tap
 * Ready; leaving afterwards keeps the points. The server enforces this, not just the screen.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findUserById, NO_SESSION_LIMITS, openDb, SESSION_LIMITS, sessionUsage, startPracticeSession, type Db } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import type { Me, PracticeClientEvents, PracticeServerEvents, PracticeSetup, PracticeState } from '../src/protocol.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;
const FRIEND: PracticeSetup = { mode: 'friend', minutes: 5, role: 'listener', agreed: true };
const RANDOM: PracticeSetup = { ...FRIEND, mode: 'random' };
const HOUR = 3_600_000;

let db: Db;

/** Records n finished-or-not sessions for this learner (each with a fresh partner), at the given time. */
function pastSessions(userId: string, n: number, mode: 'random' | 'friend', now = Date.now()) {
  for (let i = 0; i < n; i++) {
    const partner = createIdentity(db).user.id;
    expect(startPracticeSession(db, { sessionId: crypto.randomUUID(), mode, userIds: [userId, partner] }, SESSION_LIMITS, now)).toBeNull();
  }
}

describe('session limits in the database', () => {
  beforeEach(() => {
    db = openDb(':memory:');
  });
  afterEach(() => db.close());

  it('stops a sixth session in five hours, without awarding its points', () => {
    const { user } = createIdentity(db);
    pastSessions(user.id, 5, 'random');
    expect(findUserById(db, user.id)?.pointsBase).toBe(300);
    const partner = createIdentity(db).user.id;
    expect(startPracticeSession(db, { sessionId: 'sixth', mode: 'random', userIds: [partner, user.id] })).toBe(user.id);
    expect(findUserById(db, user.id)?.pointsBase).toBe(300); // unchanged
    expect(findUserById(db, partner)?.pointsBase).toBe(0); // the partner gets nothing either: nothing started
    expect(sessionUsage(db, user.id).used).toBe(5);
  });

  it('allows two Friend Mode sessions, then only Random Mode', () => {
    const { user } = createIdentity(db);
    pastSessions(user.id, 2, 'friend');
    const partner = createIdentity(db).user.id;
    expect(startPracticeSession(db, { sessionId: 'friend3', mode: 'friend', userIds: [user.id, partner] })).toBe(user.id);
    expect(startPracticeSession(db, { sessionId: 'random1', mode: 'random', userIds: [user.id, partner] })).toBeNull();
  });

  it('opens a slot again once the earliest session is five hours old', () => {
    const { user } = createIdentity(db);
    const start = Date.now() - 6 * HOUR;
    pastSessions(user.id, 1, 'random', start); // outside the window by the time "now" comes
    pastSessions(user.id, 4, 'random', start + 2 * HOUR);
    expect(sessionUsage(db, user.id).used).toBe(4);
    const partner = createIdentity(db).user.id;
    expect(startPracticeSession(db, { sessionId: 'fifth', mode: 'random', userIds: [user.id, partner] })).toBeNull();
  });
});

describe('session limits on the practice server', () => {
  let running: ReturnType<typeof createMindAllyServer>;
  let sockets: PracticeSocket[];
  let url: string;

  beforeEach(async () => {
    db = openDb(':memory:');
    sockets = [];
    running = createMindAllyServer(db, { roundMs: 5000, idleMs: 5000 });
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
    return { socket: socket.timeout(1500), raw: socket, current, user, token };
  }

  it('refuses a third Friend Mode room but still lets the learner use Random Mode', async () => {
    const host = await learner();
    pastSessions(host.user.id, 2, 'friend');
    expect(await host.socket.emitWithAck('practice:create', FRIEND)).toMatchObject({ ok: false, message: expect.stringMatching(/Friend Mode is limited to 2/) });
    expect(await host.socket.emitWithAck('practice:find', RANDOM)).toMatchObject({ ok: true });
  });

  it('refuses to seat a guest who is over the Friend Mode limit', async () => {
    const host = await learner();
    expect(await host.socket.emitWithAck('practice:create', FRIEND)).toMatchObject({ ok: true });
    const guest = await learner();
    pastSessions(guest.user.id, 2, 'friend');
    expect(await guest.socket.emitWithAck('practice:join', host.current.state!.code, true)).toMatchObject({ ok: false, message: expect.stringMatching(/Friend Mode/) });
    expect(host.current.state).toMatchObject({ phase: 'waiting', partner: null });
  });

  it('refuses any session after five in five hours', async () => {
    const me = await learner();
    pastSessions(me.user.id, 5, 'random');
    expect(await me.socket.emitWithAck('practice:find', RANDOM)).toMatchObject({ ok: false, message: expect.stringMatching(/5 practice sessions/) });
  });

  it('counts a session when both tap Ready, and keeps its points after Decline', async () => {
    const host = await learner();
    expect(await host.socket.emitWithAck('practice:create', FRIEND)).toMatchObject({ ok: true });
    const guest = await learner();
    expect(await guest.socket.emitWithAck('practice:join', host.current.state!.code, true)).toMatchObject({ ok: true });
    await host.socket.emitWithAck('practice:ready');
    await guest.socket.emitWithAck('practice:ready');
    await vi.waitFor(() => expect(host.current.state?.phase).toBe('chat'));
    for (const id of [host.user.id, guest.user.id]) {
      expect(sessionUsage(db, id)).toMatchObject({ used: 1, friend: 1 });
      expect(findUserById(db, id)?.pointsBase).toBe(60);
    }
    guest.raw.emit('practice:decline');
    await vi.waitFor(() => expect(host.current.state?.phase).toBe('ended'));
    expect(findUserById(db, host.user.id)?.pointsBase).toBe(60);
    expect(sessionUsage(db, host.user.id).used).toBe(1);
  });

  it('tells the Pairing screen what is left and why a mode is closed', async () => {
    const me = await learner();
    pastSessions(me.user.id, 2, 'friend');
    const response = await fetch(`${url}/api/me`, { headers: { Authorization: `Bearer ${me.token}` } });
    const body = (await response.json()) as Me;
    expect(body.sessions).toMatchObject({ used: 2, limit: 5, friendUsed: 2, friendLimit: 2, windowHours: 5, blocked: { random: null } });
    expect(body.sessions.blocked.friend).toMatch(/Friend Mode is limited/);
  });
});

// Developer and tester controls. Neither is reachable from the app itself.
describe('switching limits off for testing (SESSION_LIMITS=off with npm run dev)', () => {
  let running: ReturnType<typeof createMindAllyServer>;
  let url: string;
  const sockets: PracticeSocket[] = [];

  beforeEach(async () => {
    db = openDb(':memory:');
    running = createMindAllyServer(db, { roundMs: 5000, idleMs: 5000, limits: NO_SESSION_LIMITS });
    await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.disconnect();
    await running.io.close();
    db.close();
  });

  it('lets a learner past both limits keep practising, and tells the app limits are off', async () => {
    const { token, user } = createIdentity(db);
    pastSessions(user.id, 2, 'friend'); // at both normal limits: 5 sessions, 2 of them Friend Mode
    pastSessions(user.id, 3, 'random');
    const socket: PracticeSocket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect_error', reject);
      socket.once('connect', resolve);
    });
    expect(await socket.timeout(1500).emitWithAck('practice:create', FRIEND)).toMatchObject({ ok: true });
    const body = (await (await fetch(`${url}/api/me`, { headers: { Authorization: `Bearer ${token}` } })).json()) as Me;
    expect(body.sessions).toMatchObject({ limitsOff: true, blocked: { random: null, friend: null } });
  });
});

describe('npm run limits:reset', () => {
  it('clears session history (all learners, or one alias) and keeps points', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mindally-limits-'));
    const file = path.join(dir, 'test.sqlite');
    try {
      db = openDb(file);
      const one = createIdentity(db).user;
      const two = createIdentity(db).user;
      pastSessions(one.id, 2, 'friend');
      pastSessions(two.id, 2, 'friend');
      db.close();
      const run = (...args: string[]) =>
        execFileSync(process.execPath, ['--import', 'tsx', 'scripts/limits-reset.ts', ...args], { env: { ...process.env, MINDALLY_DB: file }, encoding: 'utf8' });

      expect(run(one.alias)).toMatch(/Cleared \d+ session record/);
      db = openDb(file);
      expect(sessionUsage(db, one.id).used).toBe(0);
      expect(sessionUsage(db, two.id).used).toBe(2); // only the named learner
      expect(findUserById(db, one.id)?.pointsBase).toBe(120); // points kept
      db.close();

      run();
      db = openDb(file);
      expect(sessionUsage(db, two.id).used).toBe(0);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
