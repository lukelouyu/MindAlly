/*
 * API tests for step 1. Each test file gets a fresh in-memory database and a server on a
 * random free port, so tests never touch the real data file and can run in parallel.
 */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb } from '../src/db.ts';
import { hashToken } from '../src/identity.ts';
import { createApp } from '../src/index.ts';
import type { IdentityResponse, Me, SupportDirectory } from '../src/protocol.ts';

let server: Server;
let baseUrl: string;
const db = openDb(':memory:');

beforeAll(async () => {
  server = createApp(db).listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server.close();
});

describe('anonymous identity', () => {
  it('creates an identity with a generated alias and zero points', async () => {
    const res = await fetch(`${baseUrl}/identity`, { method: 'POST' });
    expect(res.status).toBe(201);
    const body = (await res.json()) as IdentityResponse;

    expect(body.token.length).toBeGreaterThanOrEqual(40);
    expect(body.me.alias).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(body.me.points).toEqual({ base: 0, bonus: 0 });
    expect(body.me.roundsDone).toBe(0);
  });

  it('recognises the same device from its token', async () => {
    const created = (await (await fetch(`${baseUrl}/identity`, { method: 'POST' })).json()) as IdentityResponse;
    const res = await fetch(`${baseUrl}/me`, { headers: { Authorization: `Bearer ${created.token}` } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as Me).alias).toBe(created.me.alias);
  });

  it('stores only a hash of the token, never the token itself', async () => {
    const { token } = (await (await fetch(`${baseUrl}/identity`, { method: 'POST' })).json()) as IdentityResponse;
    const plain = db.prepare('SELECT COUNT(*) AS n FROM users WHERE token_hash = ?').get(token) as { n: number };
    const hashed = db.prepare('SELECT COUNT(*) AS n FROM users WHERE token_hash = ?').get(hashToken(token)) as { n: number };
    expect(plain.n).toBe(0);
    expect(hashed.n).toBe(1);
  });

  it.each([
    ['no header', {}],
    ['a wrong token', { Authorization: 'Bearer not-a-real-token' }],
    ['a malformed header', { Authorization: 'Token abc' }],
  ])('refuses /me with %s', async (_label, headers) => {
    const res = await fetch(`${baseUrl}/me`, { headers });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'unauthorised' });
  });
});

describe('Find Support directory', () => {
  it('is public and pins both 24/7 crisis lines', async () => {
    const res = await fetch(`${baseUrl}/support`);
    expect(res.status).toBe(200);
    const dir = (await res.json()) as SupportDirectory;

    const calls = dir.crisis.flatMap((c) => c.actions.map((a) => a.href));
    expect(calls).toContain('tel:1771');
    expect(calls).toContain('tel:1767');
  });

  it('lists the 12 checked services, each with an official link and a source', async () => {
    const dir = (await (await fetch(`${baseUrl}/support`)).json()) as SupportDirectory;
    expect(dir.services).toHaveLength(12);
    for (const s of dir.services) {
      expect(s.url, s.name).toMatch(/^https:\/\//);
      expect(s.source, s.name).toMatch(/^https:\/\//);
    }
    expect(new Set(dir.services.map((s) => s.id)).size).toBe(12); // ids are unique
  });
});

it('answers unknown API paths with JSON 404', async () => {
  const res = await fetch(`${baseUrl}/nope`);
  expect(res.status).toBe(404);
  expect(await res.json()).toMatchObject({ error: 'not_found' });
});

it('answers malformed JSON with a JSON 400, not an HTML error page', async () => {
  const res = await fetch(`${baseUrl}/identity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  expect(res.status).toBe(400);
  expect(res.headers.get('content-type')).toMatch(/json/);
  expect(await res.json()).toMatchObject({ error: 'bad_request' });
});
