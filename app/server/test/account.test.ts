/*
 * Optional accounts (src/account.ts, routes /api/account and /api/me/alias): password hashing,
 * validation, linking the anonymous identity, signing in on another device, the wrong-password
 * lockout, settings changes, sign-out and the privacy rules (no plain passwords stored,
 * the username never replaces the alias).
 */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  hashPassword, parseSchoolLevel, passwordProblem, SignInThrottle, usernameProblem, verifyPassword,
} from '../src/account.ts';
import { addDeviceToken, awardPracticePoints, insertAccount, openDb } from '../src/db.ts';
import { createIdentity, hashToken, newToken } from '../src/identity.ts';
import { createApp, createMindAllyServer } from '../src/index.ts';
import type {
  IdentityResponse, Me, PracticeClientEvents, PracticeServerEvents, PracticeSetup, PracticeState,
} from '../src/protocol.ts';

let server: Server;
let baseUrl: string;
const db = openDb(':memory:');
const LOCKOUT_AFTER = 3; // a smaller limit than the real 5, so the lockout test stays quick

beforeAll(async () => {
  server = createApp(db, { signInThrottle: new SignInThrottle(LOCKOUT_AFTER, 60_000) }).listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server.close();
});

// ---------------------------------------------------------------- helpers

async function newDevice(): Promise<IdentityResponse> {
  return (await (await fetch(`${baseUrl}/identity`, { method: 'POST' })).json()) as IdentityResponse;
}

function call(path: string, options: { token?: string; method?: string; body?: unknown } = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${baseUrl}${path}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

let counter = 0;
/** A fresh, valid username for each test, so tests never collide. */
function username(): string {
  counter += 1;
  return `learner_${counter}`;
}

const PASSWORD = 'quiet river 42';

async function registered(): Promise<{ token: string; name: string; me: Me }> {
  const { token } = await newDevice();
  const name = username();
  const res = await call('/account', { token, body: { username: name, password: PASSWORD } });
  expect(res.status).toBe(201);
  return { token, name, me: (await res.json()) as Me };
}

// ---------------------------------------------------------------- unit: hashing and validation

describe('password hashing', () => {
  it('stores a salted scrypt hash that never contains the password', async () => {
    const a = await hashPassword(PASSWORD);
    const b = await hashPassword(PASSWORD);
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(a).not.toContain(PASSWORD);
    expect(a).not.toBe(b); // a new random salt every time
  });

  it('accepts the right password and refuses a wrong or damaged one', async () => {
    const stored = await hashPassword(PASSWORD);
    expect(await verifyPassword(PASSWORD, stored)).toBe(true);
    expect(await verifyPassword('quiet river 43', stored)).toBe(false);
    expect(await verifyPassword(PASSWORD, 'scrypt$x$y$z$abc$def')).toBe(false);
    expect(await verifyPassword(PASSWORD, 'not a hash')).toBe(false);
  });
});

describe('validation', () => {
  it.each(['ab', '1abc', 'has space', 'a'.repeat(21), 'émile', 42, null])('refuses the username %s', (name) => {
    expect(usernameProblem(name)).not.toBeNull();
  });

  it.each(['abc', 'Calm_Otter_7', 'x'.repeat(20)])('accepts the username %s', (name) => {
    expect(usernameProblem(name)).toBeNull();
  });

  it('needs 8 to 128 characters, not containing the username', () => {
    expect(passwordProblem('short')).not.toBeNull();
    expect(passwordProblem('x'.repeat(129))).not.toBeNull();
    expect(passwordProblem('my name is otter99!', 'Otter99')).not.toBeNull();
    expect(passwordProblem('a long passphrase', 'Otter99')).toBeNull();
  });

  it('allows only the Find Support school levels, or none', () => {
    expect(parseSchoolLevel('poly')).toBe('poly');
    expect(parseSchoolLevel(null)).toBeNull();
    expect(parseSchoolLevel('')).toBeNull();
    expect(parseSchoolLevel('Raffles Institution')).toBeUndefined();
  });
});

describe('sign-in throttle', () => {
  it('locks a username after too many failures, then frees it', () => {
    const throttle = new SignInThrottle(2, 1000);
    throttle.fail('Otter', 0);
    expect(throttle.waitMs('otter', 10)).toBe(0);
    throttle.fail('OTTER', 100); // case is ignored
    expect(throttle.waitMs('otter', 200)).toBe(800);
    expect(throttle.waitMs('otter', 999)).toBe(1);
    expect(throttle.waitMs('otter', 1000)).toBe(0); // the first failure has aged out: one left, under the limit
    throttle.fail('fox', 0);
    throttle.succeed('fox');
    throttle.fail('fox', 1);
    expect(throttle.waitMs('fox', 2)).toBe(0); // success cleared the earlier failure
  });
});

// ---------------------------------------------------------------- API

describe('registration', () => {
  it('starts anonymous: no account until one is created', async () => {
    const { me } = await newDevice();
    expect(me.account).toBeNull();
  });

  it('links the anonymous identity, so points and rounds carry over', async () => {
    const { token, me: before } = await newDevice();
    const other = await newDevice();
    const id = (db.prepare('SELECT id FROM users WHERE alias = ? ORDER BY rowid DESC').get(before.alias) as { id: string }).id;
    const otherId = (db.prepare('SELECT id FROM users WHERE alias = ? ORDER BY rowid DESC').get(other.me.alias) as { id: string }).id;
    awardPracticePoints(db, id, otherId); // as if they had practised once

    const name = username();
    const res = await call('/account', { token, body: { username: name, password: PASSWORD, schoolLevel: 'jc' } });
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const me = (await res.json()) as Me;
    expect(me.alias).toBe(before.alias); // partners keep seeing the alias, never the username
    expect(me.points.base).toBe(60);
    expect(me.account).toEqual({ username: name, schoolLevel: 'jc', createdAt: expect.any(String), mustChangePassword: false });
  });

  it('stores only an scrypt hash of the password', async () => {
    const { name } = await registered();
    const row = db.prepare('SELECT password_hash AS hash FROM accounts WHERE username = ?').get(name) as { hash: string };
    expect(row.hash.startsWith('scrypt$')).toBe(true);
    expect(row.hash).not.toContain(PASSWORD);
  });

  it('refuses a taken username, whatever its case', async () => {
    const { name } = await registered();
    const { token } = await newDevice();
    const res = await call('/account', { token, body: { username: name.toUpperCase(), password: PASSWORD } });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('username_taken');
  });

  it('allows one account per identity', async () => {
    const { token } = await registered();
    const res = await call('/account', { token, body: { username: username(), password: PASSWORD } });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('account_exists');
  });

  it.each([
    ['a short password', { password: 'short' }],
    ['a bad username', { username: 'no spaces allowed' }],
    ['a school name', { schoolLevel: 'NUS High' }],
    ['a password that is not text', { password: 12345678 }],
  ])('refuses %s', async (_label, change) => {
    const { token } = await newDevice();
    const res = await call('/account', { token, body: { username: username(), password: PASSWORD, ...change } });
    expect(res.status).toBe(400);
  });

  it('needs a device token', async () => {
    const res = await call('/account', { body: { username: username(), password: PASSWORD } });
    expect(res.status).toBe(401);
  });
});

describe('signing in on another device', () => {
  it('gives the new device its own token for the same learner', async () => {
    const first = await registered();
    const res = await call('/account/sign-in', { body: { username: first.name.toUpperCase(), password: PASSWORD } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as IdentityResponse;
    expect(body.token).not.toBe(first.token);
    expect(body.token).toHaveLength(43); // same shape as an anonymous token, so practice accepts it
    expect(body.me.alias).toBe(first.me.alias);
    expect(body.me.account?.username).toBe(first.name);

    // Both devices work, and the new token is stored only as a hash.
    expect((await call('/me', { token: first.token })).status).toBe(200);
    expect((await call('/me', { token: body.token })).status).toBe(200);
    const plain = db.prepare('SELECT COUNT(*) AS n FROM device_tokens WHERE token_hash = ?').get(body.token) as { n: number };
    expect(plain.n).toBe(0);
  });

  it('gives the same answer for a wrong password and an unknown username', async () => {
    const { name } = await registered();
    const wrong = await call('/account/sign-in', { body: { username: name, password: 'not the password' } });
    const unknown = await call('/account/sign-in', { body: { username: 'nobody_here', password: PASSWORD } });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it(`locks a username after ${LOCKOUT_AFTER} wrong passwords`, async () => {
    const { name } = await registered();
    for (let i = 0; i < LOCKOUT_AFTER; i++) {
      expect((await call('/account/sign-in', { body: { username: name, password: `wrong ${i} guess` } })).status).toBe(401);
    }
    const locked = await call('/account/sign-in', { body: { username: name, password: PASSWORD } });
    expect(locked.status).toBe(429); // even the right password waits
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('refuses a request without a username or password', async () => {
    expect((await call('/account/sign-in', { body: {} })).status).toBe(400);
    expect((await call('/account/sign-in', { body: { username: 'x', password: 'p'.repeat(200) } })).status).toBe(400);
  });
});

describe('settings', () => {
  it('changes the username and school level', async () => {
    const { token } = await registered();
    const name = username();
    const res = await call('/account', { token, method: 'PATCH', body: { username: name, schoolLevel: 'uni' } });
    expect(res.status).toBe(200);
    const me = (await res.json()) as Me;
    expect(me.account).toMatchObject({ username: name, schoolLevel: 'uni' });

    const cleared = (await (await call('/account', { token, method: 'PATCH', body: { schoolLevel: null } })).json()) as Me;
    expect(cleared.account).toMatchObject({ username: name, schoolLevel: null }); // username untouched
  });

  it('refuses a taken username, a bad one, and changes without an account', async () => {
    const taken = await registered();
    const { token } = await registered();
    expect((await call('/account', { token, method: 'PATCH', body: { username: taken.name } })).status).toBe(409);
    expect((await call('/account', { token, method: 'PATCH', body: { username: 'x' } })).status).toBe(400);
    expect((await call('/account', { token, method: 'PATCH', body: { schoolLevel: 'primary' } })).status).toBe(400);
    const guest = await newDevice();
    expect((await call('/account', { token: guest.token, method: 'PATCH', body: { schoolLevel: 'sec' } })).status).toBe(404);
  });

  it('picks a new generated alias, never free text', async () => {
    const { token, me } = await newDevice();
    const res = await call('/me/alias', { token, body: { alias: 'Jane Tan' } }); // a body is ignored
    expect(res.status).toBe(200);
    const after = (await res.json()) as Me;
    expect(after.alias).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(after.alias).not.toBe('Jane Tan');
    expect(after.alias).not.toBe(me.alias);
    expect(((await (await call('/me', { token })).json()) as Me).alias).toBe(after.alias);
  });
});

describe('password change and sign-out', () => {
  it('changes the password and signs out every other device', async () => {
    const first = await registered();
    const second = (await (await call('/account/sign-in', { body: { username: first.name, password: PASSWORD } })).json()) as IdentityResponse;

    const wrong = await call('/account/password', { token: second.token, body: { currentPassword: 'nope nope', newPassword: 'a new passphrase' } });
    expect(wrong.status).toBe(403);

    const ok = await call('/account/password', { token: second.token, body: { currentPassword: PASSWORD, newPassword: 'a new passphrase' } });
    expect(ok.status).toBe(200);
    expect((await call('/me', { token: second.token })).status).toBe(200); // this device stays signed in
    expect((await call('/me', { token: first.token })).status).toBe(401); // the other one must sign in again

    expect((await call('/account/sign-in', { body: { username: first.name, password: PASSWORD } })).status).toBe(401);
    expect((await call('/account/sign-in', { body: { username: first.name, password: 'a new passphrase' } })).status).toBe(200);
  });

  it('signs this device out; the account and its progress stay', async () => {
    const { token, name, me } = await registered();
    expect((await call('/account/sign-out', { token, body: {} })).status).toBe(200);
    expect((await call('/me', { token })).status).toBe(401);

    const back = (await (await call('/account/sign-in', { body: { username: name, password: PASSWORD } })).json()) as IdentityResponse;
    expect(back.me.alias).toBe(me.alias);
  });

  it('will not sign out a guest, whose progress would be lost', async () => {
    const { token } = await newDevice();
    expect((await call('/account/sign-out', { token, body: {} })).status).toBe(409);
    expect((await call('/me', { token })).status).toBe(200);
  });
});

// ---------------------------------------------------------------- practice: signed-in devices, alias only

describe('practice with a signed-in device', () => {
  it('accepts the device token and shows the partner only the alias, never the username', async () => {
    const practiceDb = openDb(':memory:');
    const running = createMindAllyServer(practiceDb);
    await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
    const sockets: Socket<PracticeServerEvents, PracticeClientEvents>[] = [];
    try {
      // Learner A has an account and practises from a second device it signed in on.
      const a = createIdentity(practiceDb);
      insertAccount(practiceDb, { userId: a.user.id, username: 'SecretUsername', passwordHash: await hashPassword(PASSWORD), schoolLevel: 'sec' });
      const deviceToken = newToken();
      addDeviceToken(practiceDb, a.user.id, hashToken(deviceToken));
      const b = createIdentity(practiceDb);

      const connect = async (token: string) => {
        const socket: Socket<PracticeServerEvents, PracticeClientEvents> = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
        sockets.push(socket);
        const current: { state?: PracticeState } = {};
        socket.on('practice:state', (state) => { current.state = state; });
        await new Promise<void>((resolve, reject) => {
          socket.once('connect_error', reject);
          socket.once('connect', resolve);
        });
        return { socket: socket.timeout(1500), current };
      };
      const first = await connect(deviceToken);
      const second = await connect(b.token);
      const setup: PracticeSetup = { mode: 'friend', minutes: 5, role: 'listener', agreed: true };
      expect(await first.socket.emitWithAck('practice:create', setup)).toMatchObject({ ok: true });
      expect(await second.socket.emitWithAck('practice:join', first.current.state!.code, true)).toMatchObject({ ok: true });
      await vi.waitFor(() => expect(second.current.state?.partner).toBe(a.user.alias));
      expect(JSON.stringify(second.current.state)).not.toContain('SecretUsername');
    } finally {
      for (const socket of sockets) socket.disconnect();
      await running.io.close();
      practiceDb.close();
    }
  });
});
