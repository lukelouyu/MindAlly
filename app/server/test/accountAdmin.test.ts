/*
 * Account tracker for admins (src/accountAdmin.ts, /api/admin): access with ADMIN_KEYS only,
 * search, corrections, temporary passwords, lock and unlock, deletion, and the audit log.
 */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { temporaryPassword } from '../src/accountAdmin.ts';
import { openDb } from '../src/db.ts';
import { createApp } from '../src/index.ts';
import { newModeratorKey } from '../src/moderation.ts';
import type { AccountAuditEntry, AdminAccount, IdentityResponse, Me, TemporaryPasswordResponse } from '../src/protocol.ts';

const db = openDb(':memory:');
const admin = newModeratorKey('Admin Lim');
const moderator = newModeratorKey('Moderator Tan');
const toModeratorEntry = (entry: string) => ({ name: entry.split(':')[0], keyHash: entry.split(':')[1] });
let server: Server;
let offServer: Server;
let baseUrl: string;
let offUrl: string;

async function listen(app: ReturnType<typeof createApp>): Promise<[Server, string]> {
  const s = app.listen(0);
  await new Promise<void>((resolve) => s.once('listening', resolve));
  return [s, `http://127.0.0.1:${(s.address() as AddressInfo).port}/api`];
}

beforeAll(async () => {
  [server, baseUrl] = await listen(createApp(db, {
    admins: [toModeratorEntry(admin.entry)],
    moderators: [toModeratorEntry(moderator.entry)],
  }));
  [offServer, offUrl] = await listen(createApp(db)); // no ADMIN_KEYS
});

afterAll(() => {
  server.close();
  offServer.close();
});

function call(path: string, options: { token?: string; adminKey?: string; method?: string; body?: unknown; base?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.adminKey) headers['X-Admin-Key'] = options.adminKey;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${options.base ?? baseUrl}${path}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}
const asAdmin = (path: string, options: { method?: string; body?: unknown } = {}) => call(path, { ...options, adminKey: admin.key });

const PASSWORD = 'quiet river 42';
let counter = 0;

/** A learner with an account; returns their device token, username and user id. */
async function learner(): Promise<{ token: string; name: string; id: string; me: Me }> {
  const { token } = (await (await call('/identity', { method: 'POST' })).json()) as IdentityResponse;
  counter += 1;
  const name = `tracked_${counter}`;
  const me = (await (await call('/account', { token, body: { username: name, password: PASSWORD } })).json()) as Me;
  const id = (db.prepare('SELECT user_id AS id FROM accounts WHERE username = ?').get(name) as { id: string }).id;
  return { token, name, id, me };
}

const signIn = (username: string, password: string) => call('/account/sign-in', { body: { username, password } });

describe('access', () => {
  it('answers 404 when no admins are configured', async () => {
    expect((await call('/admin/accounts', { base: offUrl, adminKey: admin.key })).status).toBe(404);
  });

  it('refuses no key, a wrong key, a moderator key and a learner token', async () => {
    const { token } = await learner();
    expect((await call('/admin/accounts')).status).toBe(401);
    expect((await call('/admin/accounts', { adminKey: 'not-a-key' })).status).toBe(401);
    expect((await call('/admin/accounts', { adminKey: moderator.key })).status).toBe(401);
    expect((await call('/admin/accounts', { token })).status).toBe(401);
    expect((await call('/admin/accounts', { adminKey: token })).status).toBe(401);
  });

  it('requires an admin key for the pilot impact summary and withholds an unconfigured cohort', async () => {
    expect((await call('/admin/impact', { adminKey: moderator.key })).status).toBe(401);
    const response = await asAdmin('/admin/impact');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ impact: null });
  });

  it('lets an admin in, never caches, and never sends a password hash', async () => {
    await learner();
    const res = await asAdmin('/admin/accounts');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(text).not.toContain('scrypt$');
    expect(text).not.toContain('passwordHash');
  });
});

describe('looking up accounts', () => {
  it('lists accounts with their alias and numbers, and searches by username or alias', async () => {
    const a = await learner();
    const { accounts } = (await (await asAdmin(`/admin/accounts?q=${a.name.toUpperCase()}`)).json()) as { accounts: AdminAccount[] };
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ userId: a.id, username: a.name, alias: a.me.alias, lockedAt: null, otherDevices: 0, roundsDone: 0 });

    const byAlias = (await (await asAdmin(`/admin/accounts?q=${encodeURIComponent(a.me.alias)}`)).json()) as { accounts: AdminAccount[] };
    expect(byAlias.accounts.map((x) => x.userId)).toContain(a.id);
    const none = (await (await asAdmin('/admin/accounts?q=%25%25')).json()) as { accounts: AdminAccount[] };
    expect(none.accounts).toHaveLength(0); // % is a plain character, not a wildcard
  });

  it('shows sign-ins and other devices, and 404 for an unknown id', async () => {
    const a = await learner();
    expect((await signIn(a.name, PASSWORD)).status).toBe(200);
    const { account } = (await (await asAdmin(`/admin/accounts/${a.id}`)).json()) as { account: AdminAccount };
    expect(account.otherDevices).toBe(1);
    expect(account.lastSignInAt).toEqual(expect.any(String));
    expect((await asAdmin('/admin/accounts/no-such-id')).status).toBe(404);
  });
});

describe('changes', () => {
  it('corrects username and school level and logs which fields changed, not their values', async () => {
    const a = await learner();
    const res = await asAdmin(`/admin/accounts/${a.id}`, { method: 'PATCH', body: { username: 'renamed_by_admin', schoolLevel: 'poly' } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { account: AdminAccount }).account).toMatchObject({ username: 'renamed_by_admin', schoolLevel: 'poly' });
    expect(((await (await call('/me', { token: a.token })).json()) as Me).account?.username).toBe('renamed_by_admin');

    const { audit } = (await (await asAdmin(`/admin/accounts/${a.id}`)).json()) as { audit: AccountAuditEntry[] };
    expect(audit[0]).toMatchObject({ admin: 'Admin Lim', action: 'edit', fields: 'username, school level' });
    const stored = JSON.stringify(db.prepare('SELECT * FROM account_audit').all());
    expect(stored).not.toContain(a.name); // the old username is not kept in the log
    expect(stored).not.toContain('renamed_by_admin');
  });

  it('refuses a bad or taken username and an unknown school level', async () => {
    const a = await learner();
    const b = await learner();
    expect((await asAdmin(`/admin/accounts/${a.id}`, { method: 'PATCH', body: { username: 'no' } })).status).toBe(400);
    expect((await asAdmin(`/admin/accounts/${a.id}`, { method: 'PATCH', body: { username: b.name } })).status).toBe(409);
    expect((await asAdmin(`/admin/accounts/${a.id}`, { method: 'PATCH', body: { schoolLevel: 'Raffles' } })).status).toBe(400);
  });

  it('sets a temporary password: old password and every device out, learner asked to change it', async () => {
    const a = await learner();
    const res = await asAdmin(`/admin/accounts/${a.id}/temporary-password`, { body: {} });
    expect(res.status).toBe(200);
    const { temporaryPassword: temp, account } = (await res.json()) as TemporaryPasswordResponse;
    expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(account.mustChangePassword).toBe(true);
    expect(JSON.stringify(db.prepare('SELECT * FROM accounts WHERE user_id = ?').get(a.id))).not.toContain(temp);

    expect((await call('/me', { token: a.token })).status).toBe(401); // signed out
    expect((await signIn(a.name, PASSWORD)).status).toBe(401);
    const back = (await (await signIn(a.name, temp)).json()) as IdentityResponse;
    expect(back.me.account?.mustChangePassword).toBe(true);

    // Choosing their own password ends it.
    const changed = await call('/account/password', { token: back.token, body: { currentPassword: temp, newPassword: 'my own phrase' } });
    expect(changed.status).toBe(200);
    expect(((await (await call('/me', { token: back.token })).json()) as Me).account?.mustChangePassword).toBe(false);
  });

  it('locks: signs out every device and refuses sign-in until unlocked', async () => {
    const a = await learner();
    const lock = await asAdmin(`/admin/accounts/${a.id}/lock`, { body: {} });
    expect(lock.status).toBe(200);
    expect(((await lock.json()) as { account: AdminAccount }).account.lockedAt).toEqual(expect.any(String));
    expect((await asAdmin(`/admin/accounts/${a.id}/lock`, { body: {} })).status).toBe(409);
    expect((await call('/me', { token: a.token })).status).toBe(401);

    const refused = await signIn(a.name, PASSWORD);
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { error: string }).error).toBe('account_locked');
    expect((await signIn(a.name, 'wrong password!')).status).toBe(401); // a wrong password doesn't reveal the lock

    expect((await asAdmin(`/admin/accounts/${a.id}/unlock`, { body: {} })).status).toBe(200);
    expect((await asAdmin(`/admin/accounts/${a.id}/unlock`, { body: {} })).status).toBe(409);
    expect((await signIn(a.name, PASSWORD)).status).toBe(200);
  });

  it('deletes the account: no sign-in, the username is free, the guest identity keeps its progress', async () => {
    const a = await learner();
    const other = (await (await signIn(a.name, PASSWORD)).json()) as IdentityResponse;
    expect((await asAdmin(`/admin/accounts/${a.id}`, { method: 'DELETE' })).status).toBe(200);

    expect((await signIn(a.name, PASSWORD)).status).toBe(401);
    expect((await call('/me', { token: other.token })).status).toBe(401); // the signed-in device is out
    const guest = (await (await call('/me', { token: a.token })).json()) as Me; // the original device carries on as a guest
    expect(guest.account).toBeNull();
    expect(guest.alias).toBe(a.me.alias);
    expect((await asAdmin(`/admin/accounts/${a.id}`)).status).toBe(404);

    const { entries } = (await (await asAdmin('/admin/audit')).json()) as { entries: AccountAuditEntry[] };
    expect(entries[0]).toMatchObject({ action: 'delete', admin: 'Admin Lim', alias: a.me.alias, username: null });
  });
});

describe('temporary passwords', () => {
  it('are long enough for the password rules and differ each time', () => {
    const seen = new Set(Array.from({ length: 50 }, temporaryPassword));
    expect(seen.size).toBe(50);
    for (const p of seen) expect(p.length).toBeGreaterThanOrEqual(8);
  });
});
