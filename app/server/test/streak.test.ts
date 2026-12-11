/*
 * Day streak on Home: worked out from saved rounds, in Singapore time.
 */
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { openDb, recordCompletedRound } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createApp } from '../src/index.ts';
import type { Me } from '../src/protocol.ts';
import { singaporeToday, streakFrom } from '../src/streak.ts';

describe('streakFrom', () => {
  it('counts consecutive days ending today or yesterday', () => {
    expect(streakFrom([], '2026-12-11')).toBe(0);
    expect(streakFrom(['2026-12-11'], '2026-12-11')).toBe(1);
    expect(streakFrom(['2026-12-10', '2026-12-09', '2026-12-08'], '2026-12-11')).toBe(3); // yesterday still counts
    expect(streakFrom(['2026-12-11', '2026-12-10', '2026-12-08'], '2026-12-11')).toBe(2); // a gap ends it
    expect(streakFrom(['2026-12-09'], '2026-12-11')).toBe(0); // two days ago: broken
    expect(streakFrom(['2026-03-01', '2026-02-28'], '2026-03-01')).toBe(2); // across a month end
  });

  it('uses Singapore time for "today"', () => {
    expect(singaporeToday(Date.parse('2026-12-10T16:30:00Z'))).toBe('2026-12-11'); // 00:30 in Singapore
    expect(singaporeToday(Date.parse('2026-12-10T15:59:00Z'))).toBe('2026-12-10');
  });
});

describe('GET /api/me streak and join date', () => {
  it('starts at 0 and becomes 1 after a completed round today, for both learners', async () => {
    const db = openDb(':memory:');
    const server = createApp(db).listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const me = async (token: string) =>
      (await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })).json()) as Me;
    try {
      const a = createIdentity(db);
      const b = createIdentity(db);
      expect(await me(a.token)).toMatchObject({ streakDays: 0, joinedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/) });
      recordCompletedRound(db, { sessionId: 's1', round: 1, listenerId: a.user.id, talkerId: b.user.id });
      recordCompletedRound(db, { sessionId: 's1', round: 2, listenerId: b.user.id, talkerId: a.user.id });
      expect((await me(a.token)).streakDays).toBe(1); // two rounds on one day is still one day
      expect((await me(b.token)).streakDays).toBe(1);
    } finally {
      server.close();
      db.close();
    }
  });
});
