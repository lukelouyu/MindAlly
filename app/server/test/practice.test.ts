import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../src/db.ts';
import { createIdentity, findUserByToken } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import { createPracticeAI } from '../src/practiceAI.ts';
import type { PracticeClientEvents, PracticeServerEvents, PracticeSetup, PracticeState } from '../src/protocol.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;
const SETUP: PracticeSetup = { mode: 'friend', minutes: 5, role: 'listener', agreed: true };

function modelResponse(value: object) {
  return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(value) }] });
}

describe('Friend practice with AI', () => {
  let db: Db;
  let running: ReturnType<typeof createMindAllyServer>;
  let sockets: PracticeSocket[];

  beforeEach(() => {
    db = openDb(':memory:');
    sockets = [];
  });

  afterEach(async () => {
    for (const socket of sockets) socket.disconnect();
    await running.io.close();
    db.close();
  });

  async function begin(request: typeof fetch, roundMs?: number) {
    running = createMindAllyServer(db, { ai: createPracticeAI({ apiKey: 'test-key', model: 'test-model' }, request), roundMs });
    await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;

    async function connect() {
      const { token } = createIdentity(db);
      const socket: PracticeSocket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
      const current: { state?: PracticeState } = {};
      sockets.push(socket);
      socket.on('practice:state', (state) => { current.state = state; });
      await new Promise<void>((resolve, reject) => {
        socket.once('connect_error', reject);
        socket.once('connect', resolve);
      });
      return { socket: socket.timeout(1500), current, token };
    }

    const [a, b] = await Promise.all([connect(), connect()]);
    expect(await a.socket.emitWithAck('practice:create', { ...SETUP, agreed: false })).toMatchObject({ ok: false });
    expect(await a.socket.emitWithAck('practice:create', SETUP)).toMatchObject({ ok: true });
    expect(await b.socket.emitWithAck('practice:join', a.current.state!.code, true)).toMatchObject({ ok: true });
    expect(a.current.state?.role).toBe('listener');
    expect(b.current.state?.role).toBe('talker');
    await a.socket.emitWithAck('practice:ready');
    expect(a.current.state?.phase).toBe('preview');
    await b.socket.emitWithAck('practice:ready');
    await vi.waitFor(() => expect(a.current.state?.phase).toBe('chat'));
    return { a, b, url };
  }

  it('runs the real model adapter for private hints and checks a message before delivery', async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(modelResponse({ coaching: 'Ask permission first.', suggestion: 'Is now a good time to talk?' }))
      .mockResolvedValueOnce(modelResponse({ category: 'allow' }))
      .mockResolvedValueOnce(modelResponse({ category: 'cue' }));
    const { a, b } = await begin(request);

    const hint = await a.socket.emitWithAck('practice:hint');
    expect(hint).toMatchObject({ ok: true, value: { source: 'ai', suggestion: 'Is now a good time to talk?' } });
    expect(b.current.state?.messages).toEqual([]);
    const [, init] = request.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: 'test-model',
      output_config: { format: { type: 'json_schema' } },
    });

    expect(await a.socket.emitWithAck('practice:send', 'My email is practice@example.test')).toMatchObject({ ok: false });
    expect(request).toHaveBeenCalledTimes(1);
    expect(await b.socket.emitWithAck('practice:send', 'Can we talk later?')).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(a.current.state?.messages).toHaveLength(1));
    await delay(720);
    expect(await a.socket.emitWithAck('practice:send', 'Tell me everything now lah.')).toMatchObject({ ok: true, value: { cue: expect.any(String) } });
    expect(b.current.state?.messages.map(({ text }) => text)).toEqual(['Can we talk later?']);
    expect(findUserByToken(db, a.token)?.pointsBase).toBe(60);
  });

  it('holds a model-flagged pause and requires both learners to continue', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(modelResponse({ category: 'pause' }));
    const { a, b } = await begin(request);
    expect(await a.socket.emitWithAck('practice:send', 'This is starting to feel real for me.')).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(b.current.state).toMatchObject({ phase: 'paused', privateSupport: false, messages: [], timer: { running: false } }));
    expect(a.current.state?.privateSupport).toBe(true);
    expect(await b.socket.emitWithAck('practice:send', 'Are you ready?')).toMatchObject({ ok: false });
    await a.socket.emitWithAck('practice:ready');
    expect(a.current.state?.phase).toBe('paused');
    await b.socket.emitWithAck('practice:ready');
    await vi.waitFor(() => expect(a.current.state?.phase).toBe('chat'));
    a.socket.emit('practice:decline');
    await vi.waitFor(() => expect(b.current.state).toMatchObject({ phase: 'ended', endReason: 'declined', messages: [] }));
  });

  it('uses the reviewed hint on provider failure and swaps roles when the round ends', async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('provider unavailable'));
    const { a, b } = await begin(request, 1700);
    expect(await a.socket.emitWithAck('practice:hint')).toMatchObject({ ok: true, value: { source: 'reviewed' } });
    expect(await b.socket.emitWithAck('practice:send', 'I need some space.')).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(a.current.state).toMatchObject({ phase: 'swap', round: 2, role: 'talker', messages: [] }), { timeout: 2600 });
    expect(findUserByToken(db, a.token)?.roundsDone).toBe(1);
    expect(findUserByToken(db, b.token)?.pointsBase).toBe(60);
  });

  it('adds Find Support entries to the listener’s hint when the talker asks about support', async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('provider unavailable'));
    const { a, b } = await begin(request);
    expect(await b.socket.emitWithAck('practice:send', 'Honestly I don’t know who I could talk to about it.')).toMatchObject({ ok: true });
    const hint = await a.socket.emitWithAck('practice:hint');
    expect(hint).toMatchObject({ ok: true, value: { source: 'reviewed', support: [{ name: 'CHAT (IMH)' }, { name: 'National mindline 1771' }] } });
    expect(hint.ok && hint.value.suggestion).toMatch(/CHAT \(IMH\)/);
    const talkerHint = await b.socket.emitWithAck('practice:hint'); // the talker plays a role: no referral list
    expect(talkerHint.ok && talkerHint.value.support).toBeUndefined();
  });

  it('blocks future pairing in both directions until the learner removes the block', async () => {
    const { a, b, url } = await begin(vi.fn<typeof fetch>());
    const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
    expect(await a.socket.emitWithAck('practice:block-partner')).toMatchObject({ ok: true });
    const response = await fetch(`${url}/api/practice-blocks`, auth(a.token));
    const { blocks } = await response.json() as { blocks: { id: string }[] };
    expect(blocks).toHaveLength(1);
    expect(await b.socket.emitWithAck('practice:create', SETUP)).toMatchObject({ ok: true });
    const code = b.current.state!.code;
    expect(await a.socket.emitWithAck('practice:join', code, true)).toMatchObject({ ok: false });
    const reversed = await fetch(`${url}/api/practice-blocks/${findUserByToken(db, a.token)!.id}`, { ...auth(b.token), method: 'DELETE' });
    expect(await reversed.json()).toEqual({ blocks: [] });
    const removed = await fetch(`${url}/api/practice-blocks/${blocks[0].id}`, { ...auth(a.token), method: 'DELETE' });
    expect(await removed.json()).toEqual({ blocks: [] });
    await delay(760);
    expect(await a.socket.emitWithAck('practice:join', code, true)).toMatchObject({ ok: true });
  });

  it('records a temporary conduct hold without storing the held message', async () => {
    const { a, b, url } = await begin(vi.fn<typeof fetch>());
    expect(await a.socket.emitWithAck('practice:send', 'Go die.')).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(a.current.state).toMatchObject({ phase: 'ended', endReason: 'conduct' }));
    await vi.waitFor(() => expect(b.current.state).toMatchObject({ phase: 'ended', endReason: 'partner_safety', messages: [] }));
    expect(await a.socket.emitWithAck('practice:create', SETUP)).toMatchObject({ ok: false });
    const reconnect: PracticeSocket = io(url, { auth: { token: a.token }, transports: ['websocket'], reconnection: false });
    sockets.push(reconnect);
    await new Promise<void>((resolve, reject) => {
      reconnect.once('connect', resolve);
      reconnect.once('connect_error', reject);
    });
    expect(await reconnect.timeout(1000).emitWithAck('practice:find', { ...SETUP, mode: 'random' })).toMatchObject({ ok: false });
    expect(db.prepare('SELECT reason, transcript FROM reports').get()).toMatchObject({ reason: 'automated_abuse', transcript: '[]' });
    const appeal = (token: string) => fetch(`${url}/api/conduct-appeal`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    expect((await appeal(b.token)).status).toBe(409);
    expect(await (await appeal(a.token)).json()).toEqual({ available: false, status: 'open' });
    expect((await appeal(a.token)).status).toBe(409);
    expect(db.prepare('SELECT COUNT(*) AS n FROM conduct_appeals').get()).toEqual({ n: 1 });
    expect(findUserByToken(db, a.token)?.pointsBase).toBe(60);
  });

  it('ends the practice when a model flags apparent serious risk and keeps the sender’s reason private', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(modelResponse({ category: 'end' }));
    const { a, b } = await begin(request);
    expect(await a.socket.emitWithAck('practice:send', 'Fictional fixture for a serious-risk verdict.')).toMatchObject({ ok: false });
    expect(a.current.state).toMatchObject({ phase: 'ended', endReason: 'safety', messages: [] });
    await vi.waitFor(() => expect(b.current.state).toMatchObject({ phase: 'ended', endReason: 'partner_safety', messages: [] }));
    expect(findUserByToken(db, b.token)?.pointsBase).toBe(60);
  });
});

describe('Pairing, debrief rating and reports', () => {
  let db: Db;
  let running: ReturnType<typeof createMindAllyServer>;
  let sockets: PracticeSocket[];
  let url: string;

  beforeEach(async () => {
    db = openDb(':memory:');
    sockets = [];
    running = createMindAllyServer(db, { roundMs: 400 }); // no AI: local rules and reviewed hints
    await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    for (const socket of sockets) socket.disconnect();
    await running.io.close();
    db.close();
  });

  async function learner() {
    const { token } = createIdentity(db);
    const socket: PracticeSocket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    const current: { state?: PracticeState } = {};
    sockets.push(socket);
    socket.on('practice:state', (state) => { current.state = state; });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect_error', reject);
      socket.once('connect', resolve);
    });
    return { socket: socket.timeout(1500), current, token };
  }

  const random = (minutes: number, role: 'listener' | 'talker'): PracticeSetup => ({ mode: 'random', minutes, role, agreed: true });

  it('pairs Random Mode learners only with the same round length and keeps the first learner’s role', async () => {
    const [a, b, c] = await Promise.all([learner(), learner(), learner()]);
    expect(await a.socket.emitWithAck('practice:find', random(5, 'talker'))).toMatchObject({ ok: true });
    expect(await c.socket.emitWithAck('practice:find', random(10, 'listener'))).toMatchObject({ ok: true });
    expect(a.current.state).toMatchObject({ phase: 'waiting', mode: 'random', minutes: 5, role: 'talker' });
    expect(await b.socket.emitWithAck('practice:find', random(5, 'talker'))).toMatchObject({ ok: true });
    await vi.waitFor(() => {
      expect(a.current.state?.phase).toBe('preview');
      expect(b.current.state?.phase).toBe('preview');
    });
    expect(a.current.state?.role).toBe('talker');
    expect(b.current.state?.role).toBe('listener');
    expect(c.current.state?.phase).toBe('waiting'); // 10-minute learner is still waiting
    expect(await c.socket.emitWithAck('practice:cancel')).toMatchObject({ ok: true });
    expect(await c.socket.emitWithAck('practice:find', random(10, 'listener'))).toMatchObject({ ok: true }); // can search again
  });

  it('accepts any whole number of minutes from 5 to 10 and nothing else', async () => {
    const [a] = await Promise.all([learner()]);
    for (const bad of [4, 11, 7.5]) {
      expect(await a.socket.emitWithAck('practice:create', { ...SETUP, minutes: bad })).toMatchObject({ ok: false });
    }
    expect(await a.socket.emitWithAck('practice:create', { ...SETUP, minutes: 10 })).toMatchObject({ ok: true });
    expect(a.current.state).toMatchObject({ phase: 'waiting', minutes: 10 });
    expect(await a.socket.emitWithAck('practice:cancel')).toMatchObject({ ok: true });
    expect(await a.socket.emitWithAck('practice:create', { ...SETUP, minutes: 7 })).toMatchObject({ ok: true });
  });

  it('does not let a Random Mode room be joined by code', async () => {
    const [a, b] = await Promise.all([learner(), learner()]);
    await a.socket.emitWithAck('practice:find', random(5, 'listener'));
    expect(await b.socket.emitWithAck('practice:join', a.current.state!.code, true)).toMatchObject({ ok: false });
  });

  it('gives the Friend Mode joiner the role the host did not pick', async () => {
    const [a, b] = await Promise.all([learner(), learner()]);
    await a.socket.emitWithAck('practice:create', { ...SETUP, role: 'talker' });
    await b.socket.emitWithAck('practice:join', a.current.state!.code, true);
    await vi.waitFor(() => {
      expect(a.current.state?.phase).toBe('preview');
      expect(b.current.state?.phase).toBe('preview');
    });
    expect(a.current.state?.role).toBe('talker');
    expect(b.current.state?.role).toBe('listener');
  });

  it('turns debrief stars into the partner’s bonus once, after a completed practice', async () => {
    const [a, b] = await Promise.all([learner(), learner()]);
    expect(await a.socket.emitWithAck('practice:rate', 5)).toMatchObject({ ok: false }); // nothing completed yet
    await a.socket.emitWithAck('practice:create', SETUP);
    await b.socket.emitWithAck('practice:join', a.current.state!.code, true);
    for (const phase of ['preview', 'swap'] as const) {
      await vi.waitFor(() => expect(a.current.state?.phase).toBe(phase), { timeout: 2000 });
      await a.socket.emitWithAck('practice:ready');
      await b.socket.emitWithAck('practice:ready');
    }
    await vi.waitFor(() => expect(a.current.state).toMatchObject({ phase: 'ended', endReason: 'completed' }), { timeout: 2000 });
    expect(await a.socket.emitWithAck('practice:rate', 7)).toMatchObject({ ok: false });
    expect(await a.socket.emitWithAck('practice:rate', 5)).toMatchObject({ ok: true });
    expect(await a.socket.emitWithAck('practice:rate', 5)).toMatchObject({ ok: false }); // only once
    expect(findUserByToken(db, b.token)).toMatchObject({ pointsBase: 60, pointsBonus: 10, roundsDone: 2 });
    expect(findUserByToken(db, a.token)?.pointsBonus).toBe(0);
  });

  it('stores a report with the last messages of the practice for a moderator', async () => {
    const [a, b] = await Promise.all([learner(), learner()]);
    await a.socket.emitWithAck('practice:create', SETUP);
    await b.socket.emitWithAck('practice:join', a.current.state!.code, true);
    await vi.waitFor(() => expect(a.current.state?.phase).toBe('preview'));
    await a.socket.emitWithAck('practice:ready');
    await b.socket.emitWithAck('practice:ready');
    await vi.waitFor(() => expect(a.current.state?.phase).toBe('chat'));
    await b.socket.emitWithAck('practice:send', 'I need some space.');
    expect(await a.socket.emitWithAck('practice:report', 'not_roleplay')).toMatchObject({ ok: true });
    expect(await a.socket.emitWithAck('practice:report', 'other')).toMatchObject({ ok: false }); // too soon
    const row = db.prepare('SELECT reason, reported_id AS reportedId, transcript FROM reports').get() as Record<string, string>;
    expect(row.reason).toBe('not_roleplay');
    expect(row.reportedId).toBe(findUserByToken(db, b.token)?.id);
    expect(JSON.parse(row.transcript)).toMatchObject([{ role: 'talker', text: 'I need some space.' }]);
  });
});
