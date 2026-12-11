// Development-only automatic sign-in for duo.html (routes.ts, /api/dev/duo).
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { insertAccount, openDb } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';

async function start(duoUsernames?: string[]) {
  const db = openDb(':memory:');
  const learner = createIdentity(db);
  insertAccount(db, { userId: learner.user.id, username: 'duo_a', passwordHash: 'fixture', schoolLevel: null });
  const { server, io } = createMindAllyServer(db, { duoUsernames });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  return { base, learner, close: async () => { await io.close(); db.close(); } };
}

it('is off (404) unless usernames are configured', async () => {
  const { base, close } = await start();
  try {
    expect((await fetch(`${base}/dev/duo`)).status).toBe(404);
    expect((await fetch(`${base}/dev/duo/0`, { method: 'POST' })).status).toBe(404);
  } finally {
    await close();
  }
});

it('issues a working device token for the configured learner only', async () => {
  const { base, learner, close } = await start(['duo_a', 'missing_user']);
  try {
    expect(await (await fetch(`${base}/dev/duo`)).json()).toEqual({ usernames: ['duo_a', 'missing_user'] });
    const issued = await (await fetch(`${base}/dev/duo/0`, { method: 'POST' })).json();
    expect(issued).toMatchObject({ alias: learner.user.alias, username: 'duo_a' });
    const me = await (await fetch(`${base}/me`, { headers: { Authorization: `Bearer ${issued.token}` } })).json();
    expect(me.account.username).toBe('duo_a');
    expect((await fetch(`${base}/dev/duo/1`, { method: 'POST' })).status).toBe(404); // no such account
    expect((await fetch(`${base}/dev/duo/5`, { method: 'POST' })).status).toBe(404); // no such phone
  } finally {
    await close();
  }
});
