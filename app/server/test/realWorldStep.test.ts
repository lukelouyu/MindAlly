/*
 * The real-world step and its 1-week check-in (pitch slide 10). After practice a learner may pick one
 * fixed step; Home asks how it went 7 days later by the server's clock. Rules tested here:
 * one open step per learner, the 7-day gate, skipping, fixed ids only, and that every route needs
 * the learner's anonymous token. The clock is injected, so nothing waits a week.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { answerCheckIn, CHECK_IN_DELAY_MS, chooseStep, openDb, pendingStep, type Db } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createApp } from '../src/index.ts';
import type { PendingStepResponse } from '../src/protocol.ts';

const START = Date.parse('2026-12-11T09:00:00.000Z');
const DAY = 24 * 3_600_000;

describe('real-world step in the database', () => {
  let db: Db;
  beforeEach(() => {
    db = openDb(':memory:');
  });
  afterEach(() => db.close());

  it('saves a chosen step, due 7 days later', () => {
    const { user } = createIdentity(db);
    const step = chooseStep(db, user.id, 'check_in', START);
    expect(step).toEqual({
      action: 'check_in',
      chosenAt: '2026-12-11T09:00:00.000Z',
      dueAt: '2026-12-18T09:00:00.000Z',
      due: false,
    });
    expect(CHECK_IN_DELAY_MS).toBe(7 * DAY);
    expect(pendingStep(db, user.id, START)).toEqual(step);
  });

  it('keeps one open step per learner: a second choice changes nothing', () => {
    const { user } = createIdentity(db);
    chooseStep(db, user.id, 'check_in', START);
    expect(chooseStep(db, user.id, 'invite', START + DAY)).toBeNull();
    expect(pendingStep(db, user.id, START + DAY)).toMatchObject({ action: 'check_in', dueAt: '2026-12-18T09:00:00.000Z' });
    const n = db.prepare('SELECT COUNT(*) AS n FROM real_world_steps WHERE user_id = ?').get(user.id) as { n: number };
    expect(n.n).toBe(1);
  });

  it('refuses a second open step even when written directly (the UNIQUE index)', () => {
    const { user } = createIdentity(db);
    chooseStep(db, user.id, 'check_in', START);
    const insert = () =>
      db
        .prepare("INSERT INTO real_world_steps (user_id, action, chosen_at, due_at) VALUES (?, 'invite', 'x', 'y')")
        .run(user.id);
    expect(insert).toThrow(/UNIQUE/);
  });

  it('opens the check-in only once 7 days have passed', () => {
    const { user } = createIdentity(db);
    chooseStep(db, user.id, 'share_support', START);
    const justBefore = START + 7 * DAY - 1;
    expect(pendingStep(db, user.id, justBefore)?.due).toBe(false);
    expect(answerCheckIn(db, user.id, 'did_it', justBefore)).toBe('not_due');
    expect(pendingStep(db, user.id, justBefore)).not.toBeNull(); // still open, nothing saved

    expect(pendingStep(db, user.id, START + 7 * DAY)?.due).toBe(true);
    expect(answerCheckIn(db, user.id, 'did_it', START + 7 * DAY)).toBe('saved');
    expect(pendingStep(db, user.id, START + 7 * DAY)).toBeNull();
    const row = db.prepare('SELECT outcome, answered_at AS at FROM real_world_steps WHERE user_id = ?').get(user.id);
    expect(row).toEqual({ outcome: 'did_it', at: '2026-12-18T09:00:00.000Z' });
  });

  it('even "skip" waits for the 7 days', () => {
    const { user } = createIdentity(db);
    chooseStep(db, user.id, 'invite', START);
    expect(answerCheckIn(db, user.id, 'skipped', START + DAY)).toBe('not_due');
  });

  it('skipping closes the step, so a new one can be chosen', () => {
    const { user } = createIdentity(db);
    chooseStep(db, user.id, 'invite', START);
    const later = START + 8 * DAY;
    expect(answerCheckIn(db, user.id, 'skipped', later)).toBe('saved');
    expect(pendingStep(db, user.id, later)).toBeNull();
    expect(chooseStep(db, user.id, 'check_in', later)).toMatchObject({ action: 'check_in', due: false });
  });

  it('answers only once, and only when there is a step', () => {
    const { user } = createIdentity(db);
    expect(answerCheckIn(db, user.id, 'no_chance', START)).toBe('none');
    chooseStep(db, user.id, 'check_in', START);
    expect(answerCheckIn(db, user.id, 'no_chance', START + 7 * DAY)).toBe('saved');
    expect(answerCheckIn(db, user.id, 'tried', START + 7 * DAY)).toBe('none');
  });

  it("keeps learners apart: one learner's step never blocks or answers another's", () => {
    const a = createIdentity(db).user;
    const b = createIdentity(db).user;
    chooseStep(db, a.id, 'check_in', START);
    expect(chooseStep(db, b.id, 'invite', START)).not.toBeNull();
    expect(answerCheckIn(db, b.id, 'did_it', START + 7 * DAY)).toBe('saved');
    expect(pendingStep(db, a.id, START + 7 * DAY)).toMatchObject({ action: 'check_in', due: true });
  });

  it('accepts only the fixed ids, never free text', () => {
    const { user } = createIdentity(db);
    expect(() => chooseStep(db, user.id, 'Talk to Jamie on Friday' as never, START)).toThrow(/CHECK/);
    chooseStep(db, user.id, 'check_in', START);
    expect(() => answerCheckIn(db, user.id, 'It went well with Jamie' as never, START + 7 * DAY)).toThrow(/CHECK/);
  });
});

describe('real-world step API', () => {
  const db = openDb(':memory:');
  let clock = START; // the server's clock for these tests
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApp(db, { now: () => clock }).listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterAll(() => {
    server.close();
    db.close();
  });
  beforeEach(() => {
    clock = START;
  });

  function call(token: string | null, path: string, body?: unknown) {
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(`${baseUrl}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  it('needs the learner’s token on every route', async () => {
    expect((await call(null, '/action')).status).toBe(401);
    expect((await call(null, '/action', { action: 'check_in' })).status).toBe(401);
    expect((await call('not-a-token', '/action/check-in', { outcome: 'did_it' })).status).toBe(401);
  });

  it('runs the whole loop: choose, wait 7 days, check in, choose again', async () => {
    const { token } = createIdentity(db);
    expect(((await (await call(token, '/action')).json()) as PendingStepResponse).step).toBeNull();

    const chosen = await call(token, '/action', { action: 'invite' });
    expect(chosen.status).toBe(201);
    expect(((await chosen.json()) as PendingStepResponse).step).toMatchObject({ action: 'invite', due: false });

    const again = await call(token, '/action', { action: 'check_in' });
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: string }).error).toBe('step_open');

    clock = START + 6 * DAY;
    expect(((await (await call(token, '/action')).json()) as PendingStepResponse).step?.due).toBe(false);
    expect((await call(token, '/action/check-in', { outcome: 'did_it' })).status).toBe(409);

    clock = START + 7 * DAY;
    expect(((await (await call(token, '/action')).json()) as PendingStepResponse).step?.due).toBe(true);
    expect((await call(token, '/action/check-in', { outcome: 'tried' })).status).toBe(200);
    expect(((await (await call(token, '/action')).json()) as PendingStepResponse).step).toBeNull();
    expect((await call(token, '/action/check-in', { outcome: 'tried' })).status).toBe(404);

    expect((await call(token, '/action', { action: 'check_in' })).status).toBe(201);
  });

  it.each([
    ['an unknown step', '/action', { action: 'call_their_parents' }],
    ['free text as the step', '/action', { action: 'Check in on Jamie' }],
    ['no step', '/action', {}],
    ['an unknown answer', '/action/check-in', { outcome: 'great' }],
  ])('refuses %s with 400 and saves nothing', async (_label, path, body) => {
    const { token, user } = createIdentity(db);
    const res = await call(token, path, body);
    expect(res.status).toBe(400);
    const n = db.prepare('SELECT COUNT(*) AS n FROM real_world_steps WHERE user_id = ?').get(user.id) as { n: number };
    expect(n.n).toBe(0);
  });
});
