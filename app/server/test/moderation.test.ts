/*
 * Moderator console API and the report retention rule.
 *   - access: only a moderator key from the server's list gets in; learner tokens get 401
 *   - review: list, open, record an outcome from the fixed list, once
 *   - retention: transcripts are deleted 30 days after review, or 90 days after the report if
 *     nobody reviewed it. The clock is injected, so no test waits.
 */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  deleteExpiredReportTranscripts, getReport, insertReport, listOpenReports, openDb, REPORT_RETENTION, reviewReport, type Db,
} from '../src/db.ts';
import { hashToken } from '../src/identity.ts';
import { createApp } from '../src/index.ts';
import { hashKey, newModeratorKey, startReportRetention } from '../src/moderation.ts';
import { parseModeratorKeys } from '../src/config.ts';
import type { IdentityResponse, PracticeMessage, ReportDetail, ReportSummary } from '../src/protocol.ts';

const DAY = 24 * 60 * 60_000;
const START = Date.parse('2026-12-01T02:00:00.000Z');
const MOD_KEY = 'test-moderator-key-not-a-real-secret';
const TRANSCRIPT: PracticeMessage[] = [
  { id: 1, role: 'talker', text: 'I have a big exam tomorrow and I can’t sleep.' },
  { id: 2, role: 'listener', text: 'That sounds stressful. What’s on your mind most?' },
];

async function listen(app: ReturnType<typeof createApp>): Promise<{ server: Server; url: string }> {
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api` };
}

/** Makes a learner through the real API, and returns their token and user id. */
async function learner(db: Db, url: string): Promise<{ token: string; id: string; alias: string }> {
  const { token, me } = (await (await fetch(`${url}/identity`, { method: 'POST' })).json()) as IdentityResponse;
  const { id } = db.prepare('SELECT id FROM users WHERE token_hash = ?').get(hashToken(token)) as { id: string };
  return { token, id, alias: me.alias };
}

describe('moderator console API', () => {
  const db = openDb(':memory:');
  let clock = START;
  let server: Server;
  let url: string;
  let reporter: Awaited<ReturnType<typeof learner>>;
  let reported: Awaited<ReturnType<typeof learner>>;
  let reportId: number;
  const asModerator = { 'X-Moderator-Key': MOD_KEY };

  beforeAll(async () => {
    ({ server, url } = await listen(createApp(db, { moderators: [{ name: 'Mod A', keyHash: hashKey(MOD_KEY) }], now: () => clock })));
    reporter = await learner(db, url);
    reported = await learner(db, url);
    reportId = insertReport(db, { reporterId: reporter.id, reportedId: reported.id, reason: 'unsafe', transcript: JSON.stringify(TRANSCRIPT) }, clock);
  });
  afterAll(() => {
    server.close();
  });

  describe('access', () => {
    it.each([
      ['no key', {}],
      ['a learner token as Bearer', () => ({ Authorization: `Bearer ${reporter.token}` })],
      ['a learner token as the moderator key', () => ({ 'X-Moderator-Key': reporter.token })],
      ['a wrong moderator key', { 'X-Moderator-Key': 'guess' }],
    ])('refuses %s with 401', async (_label, headers) => {
      const h = typeof headers === 'function' ? headers() : headers;
      for (const path of ['/moderation/reports', `/moderation/reports/${reportId}`]) {
        const res = await fetch(`${url}${path}`, { headers: h });
        expect(res.status, path).toBe(401);
        expect(await res.json()).toMatchObject({ error: 'unauthorised' });
      }
    });

    it('does not let a learner review a report', async () => {
      const res = await fetch(`${url}/moderation/reports/${reportId}/review`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${reporter.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome: 'no_action' }),
      });
      expect(res.status).toBe(401);
      expect(getReport(db, reportId)?.status).toBe('open');
    });

    it('lets a moderator in, and tells caches not to keep the answer', async () => {
      const res = await fetch(`${url}/moderation/reports`, { headers: asModerator });
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('answers 404 when the server has no moderators configured', async () => {
      const off = await listen(createApp(db));
      try {
        const res = await fetch(`${off.url}/moderation/reports`, { headers: asModerator });
        expect(res.status).toBe(404);
      } finally {
        off.server.close();
      }
    });
  });

  describe('review', () => {
    it('lists open reports with aliases and no chat text', async () => {
      const { reports } = (await (await fetch(`${url}/moderation/reports`, { headers: asModerator })).json()) as { reports: ReportSummary[] };
      expect(reports).toEqual([
        { id: reportId, createdAt: new Date(START).toISOString(), reason: 'unsafe', reporter: reporter.alias, reported: reported.alias, messageCount: 2 },
      ]);
    });

    it('opens one report with its transcript and when it will be deleted', async () => {
      const report = (await (await fetch(`${url}/moderation/reports/${reportId}`, { headers: asModerator })).json()) as ReportDetail;
      expect(report).toMatchObject({ status: 'open', outcome: null, reviewer: null, transcript: TRANSCRIPT });
      expect(report.transcriptDeletesAt).toBe(new Date(START + REPORT_RETENTION.openDays * DAY).toISOString());
    });

    it.each([['a made-up outcome', { outcome: 'banned' }], ['free text', { outcome: 'they seemed fine to me' }], ['nothing', {}]])(
      'refuses %s', async (_label, body) => {
        const res = await fetch(`${url}/moderation/reports/${reportId}/review`, {
          method: 'POST', headers: { ...asModerator, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        expect(res.status).toBe(400);
      },
    );

    it('records the outcome, the moderator and the time, once', async () => {
      clock = START + 2 * DAY;
      const review = () =>
        fetch(`${url}/moderation/reports/${reportId}/review`, {
          method: 'POST', headers: { ...asModerator, 'Content-Type': 'application/json' }, body: JSON.stringify({ outcome: 'warned' }),
        });
      const res = await review();
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        status: 'reviewed', outcome: 'warned', reviewer: 'Mod A', reviewedAt: new Date(clock).toISOString(),
        transcriptDeletesAt: new Date(clock + REPORT_RETENTION.reviewedDays * DAY).toISOString(),
      });
      expect(listOpenReports(db)).toEqual([]); // it has left the open list

      const again = await review();
      expect(again.status).toBe(409);
    });

    it.each(['999', 'abc', '-1'])('answers 404 for report %s', async (id) => {
      expect((await fetch(`${url}/moderation/reports/${id}`, { headers: asModerator })).status).toBe(404);
      const res = await fetch(`${url}/moderation/reports/${id}/review`, {
        method: 'POST', headers: { ...asModerator, 'Content-Type': 'application/json' }, body: JSON.stringify({ outcome: 'no_action' }),
      });
      expect(res.status).toBe(404);
    });
  });
});

describe('moderator keys (MODERATOR_KEYS)', () => {
  it('reads name:hash entries and skips bad ones without showing them', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { key, entry } = newModeratorKey('Ms Tan');
    const moderators = parseModeratorKeys(`${entry}, broken-entry, Mr Lim:${'a'.repeat(64)}`);
    expect(moderators.map((m) => m.name)).toEqual(['Ms Tan', 'Mr Lim']);
    expect(moderators[0].keyHash).toBe(hashKey(key));
    expect(warn.mock.calls.flat().join(' ')).not.toContain('broken-entry');
    warn.mockRestore();
  });
});

describe('retention rule', () => {
  function setup() {
    const db = openDb(':memory:');
    db.prepare("INSERT INTO users (id, token_hash, alias) VALUES ('a', 'ha', 'Calm Otter'), ('b', 'hb', 'Kind Panda')").run();
    const add = (at: number) => insertReport(db, { reporterId: 'a', reportedId: 'b', reason: 'personal', transcript: JSON.stringify(TRANSCRIPT) }, at);
    return { db, add };
  }

  it('deletes a reviewed transcript 30 days after the review, and keeps the decision', () => {
    const { db, add } = setup();
    const id = add(START);
    reviewReport(db, { id, outcome: 'no_action', reviewer: 'Mod A' }, START + 5 * DAY);

    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, START + 35 * DAY - 1)).toBe(0);
    expect(getReport(db, id)?.transcript).toEqual(TRANSCRIPT);

    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, START + 35 * DAY)).toBe(1);
    expect(getReport(db, id)).toMatchObject({
      transcript: null, messageCount: 0, transcriptDeletesAt: null, status: 'reviewed', outcome: 'no_action', reviewer: 'Mod A',
    });
    expect(db.prepare('SELECT transcript FROM reports WHERE id = ?').get(id)).toEqual({ transcript: '[]' }); // no chat text left
    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, START + 400 * DAY)).toBe(0); // only once
  });

  it('deletes an unreviewed transcript after the longer 90-day cap, but it stays open for review', () => {
    const { db, add } = setup();
    const id = add(START);
    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, START + 89 * DAY)).toBe(0); // past 30 days: still kept
    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, START + 90 * DAY)).toBe(1);
    expect(getReport(db, id)).toMatchObject({ status: 'open', transcript: null });
    expect(listOpenReports(db).map((r) => r.id)).toEqual([id]);
  });

  it('also handles reports saved before migration 8, in SQLite’s own time format', () => {
    const { db } = setup();
    db.prepare("INSERT INTO reports (reporter_id, reported_id, reason, transcript, created_at) VALUES ('a', NULL, 'other', '[]', '2026-09-01 08:00:00')").run();
    const [old] = listOpenReports(db);
    expect(old).toMatchObject({ createdAt: '2026-09-01T08:00:00Z', reported: null, messageCount: 0 });
    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, Date.parse('2026-11-30T07:59:59Z'))).toBe(0);
    expect(deleteExpiredReportTranscripts(db, REPORT_RETENTION, Date.parse('2026-11-30T08:00:00Z'))).toBe(1);
  });

  describe('timer', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('sweeps at startup and then on every tick, without keeping the process alive', () => {
      vi.useFakeTimers();
      const { db, add } = setup();
      add(START - 100 * DAY); // already past the cap when the server starts
      const later = add(START);
      let clock = START;
      const unref = vi.spyOn(globalThis, 'setInterval');
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});

      const stop = startReportRetention(db, { intervalMs: 60_000, now: () => clock });
      expect(listOpenReports(db).map((r) => r.messageCount)).toEqual([0, 2]); // startup sweep
      const timer = unref.mock.results[0].value as NodeJS.Timeout;
      expect(timer.hasRef()).toBe(false);

      clock = START + 90 * DAY;
      vi.advanceTimersByTime(60_000);
      expect(getReport(db, later)?.transcript).toBeNull();

      stop();
      log.mockRestore();
    });
  });
});
