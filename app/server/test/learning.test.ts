import type { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import { expect, it } from 'vitest';
import { insertAccount, openDb, recordCompletedRound } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import { assessment, lessons } from '../src/learningContent.ts';

it('requires passed lessons and assessment (not approval) at the live practice entry points', async () => {
  const db = openDb(':memory:');
  const learner = createIdentity(db);
  const guest = createIdentity(db);
  const partner = createIdentity(db);
  insertAccount(db, { userId: learner.user.id, username: 'pilot_learner', passwordHash: 'fixture', schoolLevel: null });
  insertAccount(db, { userId: partner.user.id, username: 'pilot_partner', passwordHash: 'fixture', schoolLevel: null });
  const { server, io: sockets } = createMindAllyServer(db, { pilot: new Set([learner.user.id, partner.user.id]) });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const connect = (token: string) => io(base, { auth: { token }, transports: ['websocket'], reconnection: false }).timeout(1500);
  const a = connect(learner.token);
  const b = connect(guest.token);
  const c = connect(partner.token);
  const setup = { role: 'listener', minutes: 5, agreed: true };
  const post = (path: string, body: unknown, token: string) => fetch(`${base}/api/learning/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const submission = { answers: assessment.map((question) => question[2]), agreed: true };

  try {
    expect(await a.emitWithAck('practice:find', setup)).toMatchObject({ ok: false });
    expect((await post('assessment', submission, learner.token)).status).toBe(400);
    expect((await post('lesson', { lesson: 0, answer: lessons[0][5] }, '')).status).toBe(401);
    // The guest never studies, so stays locked out; passing is enough for the other two.
    for (const { token } of [learner, partner]) {
      for (const [lesson, item] of lessons.entries()) {
        expect((await post('lesson', { lesson, answer: item[5] }, token)).status).toBe(200);
      }
      const result = await post('assessment', submission, token);
      expect(await result.json()).toMatchObject({ passed: true, score: 5 });
    }
    for (const round of [1, 2] as const) {
      recordCompletedRound(db, { sessionId: 'previous', round, listenerId: learner.user.id, talkerId: partner.user.id });
    }
    const waiting = new Promise<{ code: string; scenarioTitle: string; scenarioRoleTip: string }>(
      (resolve) => a.once('practice:state', resolve),
    );
    expect(await a.emitWithAck('practice:create', setup)).toMatchObject({ ok: true });
    const { code, scenarioTitle, scenarioRoleTip } = await waiting;
    expect(scenarioTitle).toBe('Waiting for exam results');
    expect(scenarioRoleTip).toContain('Acknowledge the uncertainty');
    expect(await b.emitWithAck('practice:join', code, true)).toMatchObject({ ok: false });
    expect(await c.emitWithAck('practice:join', code, true)).toMatchObject({ ok: true });
    expect(await a.emitWithAck('practice:ready')).toMatchObject({ ok: true });
    expect(await c.emitWithAck('practice:ready')).toMatchObject({ ok: true });
  } finally {
    a.disconnect();
    b.disconnect();
    c.disconnect();
    await sockets.close();
    db.close();
  }
});
