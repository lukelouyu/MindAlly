/*
 * Database access. Every SQL statement in the app lives in this file, so moving from
 * SQLite to Postgres later only touches here.
 *
 * We use Node's built-in `node:sqlite` (no native module to compile on Windows).
 * Privacy rule: chat text is NEVER stored. See docs/ARCHITECTURE.md section 3.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { HomeContent, StrategiesContent, SupportDirectory } from './protocol.ts';

export type Db = DatabaseSync;

/** A row of the users table. The token is stored only as a SHA-256 hash (see identity.ts). */
export interface UserRow {
  id: string;
  alias: string;
  pointsBase: number;
  pointsBonus: number;
  roundsDone: number;
}

/** One finished role-play round. Who took part and when, never what was said. */
export interface CompletedRound {
  id: number;
  sessionId: string; // one practice (both rounds); separate from the reusable six-letter room code
  round: 1 | 2;
  listenerId: string;
  talkerId: string;
  completedAt: string; // ISO 8601, UTC
}

/*
 * Migrations: an ordered list of schema changes. SQLite's `user_version` remembers how many
 * have run, so each runs exactly once, in order, on every copy of the database.
 * Rule: never edit or reorder an existing entry. To change the schema, append a new one.
 */
const MIGRATIONS: string[] = [
  // 1: anonymous users (step 1). IF NOT EXISTS because early dev databases made this table
  //    before migrations existed.
  `CREATE TABLE IF NOT EXISTS users (
     id           TEXT PRIMARY KEY,
     token_hash   TEXT NOT NULL UNIQUE,
     alias        TEXT NOT NULL,
     points_base  INTEGER NOT NULL DEFAULT 0,
     points_bonus INTEGER NOT NULL DEFAULT 0,
     created_at   TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  // 2: rounds completed, shown on Home like the prototype ("6 rounds done").
  `ALTER TABLE users ADD COLUMN rounds_done INTEGER NOT NULL DEFAULT 0`,
  // 3: reports for human moderators (step 4). The only place chat text is ever stored: the last
  //    20 messages of the reported practice, so a moderator can see what happened. Aliases only.
  `CREATE TABLE IF NOT EXISTS reports (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     reporter_id TEXT NOT NULL REFERENCES users(id),
     reported_id TEXT REFERENCES users(id),
     reason      TEXT NOT NULL,
     transcript  TEXT NOT NULL,
     created_at  TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  // 4: a durable record of every completed round. UNIQUE (session_id, round) makes a repeated
  //    save of the same round impossible, which is what keeps rounds_done from counting twice.
  //    No chat text: only who took part, in which role, and when.
  `CREATE TABLE IF NOT EXISTS completed_rounds (
     id           INTEGER PRIMARY KEY AUTOINCREMENT,
     session_id   TEXT NOT NULL,
     round        INTEGER NOT NULL CHECK (round IN (1, 2)),
     listener_id  TEXT NOT NULL REFERENCES users(id),
     talker_id    TEXT NOT NULL REFERENCES users(id),
     completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     UNIQUE (session_id, round)
   )`,
  // 5: app content (Home's coping strategies and the Find Support directory). Filled from the
  //    JSON files in server/seed by `npm run content:seed` (src/content.ts), not written in code.
  //    Lists that are only ever read whole (steps, actions, tags) are stored as JSON text.
  `CREATE TABLE IF NOT EXISTS content_text (
     key   TEXT PRIMARY KEY,
     value TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS strategy_topics (
     id    TEXT PRIMARY KEY,
     label TEXT NOT NULL,
     sort  INTEGER NOT NULL
   );
   CREATE TABLE IF NOT EXISTS strategies (
     id       TEXT PRIMARY KEY,
     topic_id TEXT NOT NULL REFERENCES strategy_topics(id),
     sort     INTEGER NOT NULL,
     kicker   TEXT NOT NULL,
     title    TEXT NOT NULL,
     summary  TEXT NOT NULL,
     minutes  INTEGER NOT NULL,
     icon     TEXT NOT NULL,
     tint     TEXT NOT NULL,
     intro    TEXT NOT NULL,
     steps    TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS support_crisis (
     sort    INTEGER PRIMARY KEY,
     name    TEXT NOT NULL,
     detail  TEXT NOT NULL,
     actions TEXT NOT NULL,
     source  TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS support_services (
     id     TEXT PRIMARY KEY,
     sort   INTEGER NOT NULL,
     name   TEXT NOT NULL,
     type   TEXT NOT NULL,
     who    TEXT NOT NULL,
     cost   TEXT NOT NULL,
     status TEXT NOT NULL,
     area   TEXT NOT NULL,
     inst   TEXT,
     reach  TEXT NOT NULL,
     url    TEXT NOT NULL,
     source TEXT NOT NULL
   )`,
  // 6: every practice session that started (both learners tapped Ready), one row per learner.
  //    It enforces the session limits from the pitch (slide 15): it is written in the same
  //    transaction as the base points, so points and limits can never disagree.
  `CREATE TABLE IF NOT EXISTS session_starts (
     session_id TEXT NOT NULL,
     user_id    TEXT NOT NULL REFERENCES users(id),
     mode       TEXT NOT NULL CHECK (mode IN ('random', 'friend')),
     started_at TEXT NOT NULL,
     PRIMARY KEY (session_id, user_id)
   );
   CREATE INDEX IF NOT EXISTS session_starts_by_user ON session_starts (user_id, started_at)`,
];

/** Practice limits from the pitch (slide 15): per rolling five-hour window, at most 5 sessions, 2 of them in Friend Mode. */
export const SESSION_LIMITS = { windowMs: 5 * 60 * 60_000, sessions: 5, friend: 2 };
export type SessionLimits = typeof SESSION_LIMITS;

export interface SessionUsage {
  used: number; // sessions started in the current window
  friend: number; // of those, Friend Mode sessions
  oldestAt: string | null; // when the oldest counted session started (the window frees a slot 5 hours later)
}

export function sessionUsage(db: Db, userId: string, limits: SessionLimits = SESSION_LIMITS, now = Date.now()): SessionUsage {
  const since = new Date(now - limits.windowMs).toISOString(); // same format as started_at, so text order is time order
  const row = db
    .prepare(
      `SELECT COUNT(*) AS used, COALESCE(SUM(mode = 'friend'), 0) AS friend, MIN(started_at) AS oldestAt
         FROM session_starts WHERE user_id = ? AND started_at > ?`,
    )
    .get(userId, since) as { used: number; friend: number; oldestAt: string | null };
  return { used: Number(row.used), friend: Number(row.friend), oldestAt: row.oldestAt };
}

/** Why this learner can't start another session of this mode now, or null when they can. */
export function sessionLimitProblem(usage: SessionUsage, mode: 'random' | 'friend', limits: SessionLimits = SESSION_LIMITS): string | null {
  const hours = limits.windowMs / 3_600_000;
  if (usage.used >= limits.sessions) {
    return `You’ve done ${limits.sessions} practice sessions in the last ${hours} hours. Take a break; a new session opens up ${hours} hours after your earliest one.`;
  }
  if (mode === 'friend' && usage.friend >= limits.friend) {
    return `Friend Mode is limited to ${limits.friend} sessions every ${hours} hours, to keep points fair. Try Random Mode, or come back later.`;
  }
  return null;
}

/**
 * Starts a practice session: checks both learners against the limits, records the start and adds
 * the 60 base points to each, all in one transaction. Returns the id of a learner who is over a
 * limit (and changes nothing), or null when the session started.
 */
export function startPracticeSession(
  db: Db,
  session: { sessionId: string; mode: 'random' | 'friend'; userIds: [string, string] },
  limits: SessionLimits = SESSION_LIMITS,
  now = Date.now(),
): string | null {
  db.exec('BEGIN IMMEDIATE'); // take the write lock now, so two servers can't both pass the check
  try {
    for (const userId of session.userIds) {
      if (sessionLimitProblem(sessionUsage(db, userId, limits, now), session.mode, limits)) {
        db.exec('ROLLBACK');
        return userId;
      }
    }
    const startedAt = new Date(now).toISOString();
    const insert = db.prepare('INSERT INTO session_starts (session_id, user_id, mode, started_at) VALUES (?, ?, ?, ?)');
    for (const userId of session.userIds) insert.run(session.sessionId, userId, session.mode, startedAt);
    awardPracticePoints(db, ...session.userIds);
    db.exec('COMMIT');
    return null;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function migrate(db: Db): void {
  const { user_version: done } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let i = done; i < MIGRATIONS.length; i++) {
    // Each migration and its version bump succeed or fail together.
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Database migration ${i + 1} failed: ${(err as Error).message}`);
    }
  }
}

export function openDb(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;'); // lets reads continue while a write happens
  db.exec('PRAGMA busy_timeout = 5000;'); // another process (e.g. the demo load test) may be writing: wait, don't fail
  migrate(db);
  return db;
}

export function insertUser(db: Db, user: { id: string; tokenHash: string; alias: string }): void {
  db.prepare('INSERT INTO users (id, token_hash, alias) VALUES (?, ?, ?)').run(user.id, user.tokenHash, user.alias);
}

export function findUserByTokenHash(db: Db, tokenHash: string): UserRow | undefined {
  const row = db
    .prepare(
      `SELECT id, alias, points_base AS pointsBase, points_bonus AS pointsBonus, rounds_done AS roundsDone
         FROM users WHERE token_hash = ?`,
    )
    .get(tokenHash);
  return row as UserRow | undefined;
}

export function awardPracticePoints(db: Db, firstUserId: string, secondUserId: string): void {
  db.prepare('UPDATE users SET points_base = points_base + 60 WHERE id IN (?, ?)')
    .run(firstUserId, secondUserId);
}

/**
 * Saves a finished round and adds it to both learners' rounds_done, in one transaction: either
 * both happen or neither does. Saving the same session and round again changes nothing.
 * Returns true when this call saved the round, false when it had already been saved.
 */
export function recordCompletedRound(
  db: Db,
  round: { sessionId: string; round: 1 | 2; listenerId: string; talkerId: string },
): boolean {
  db.exec('BEGIN IMMEDIATE'); // take the write lock now, so no other process slips in between
  try {
    const { changes } = db
      .prepare('INSERT OR IGNORE INTO completed_rounds (session_id, round, listener_id, talker_id) VALUES (?, ?, ?, ?)')
      .run(round.sessionId, round.round, round.listenerId, round.talkerId);
    if (changes === 1) {
      db.prepare('UPDATE users SET rounds_done = rounds_done + 1 WHERE id IN (?, ?)').run(round.listenerId, round.talkerId);
    }
    db.exec('COMMIT');
    return changes === 1;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Completed rounds saved after the given row id (0 = all), oldest first. */
export function listCompletedRounds(db: Db, afterId = 0): CompletedRound[] {
  return db
    .prepare(
      `SELECT id, session_id AS sessionId, round, listener_id AS listenerId, talker_id AS talkerId,
              completed_at AS completedAt
         FROM completed_rounds WHERE id > ? ORDER BY id`,
    )
    .all(afterId) as unknown as CompletedRound[];
}

/** Highest completed-round row id so far (0 when there are none). */
export function lastCompletedRoundId(db: Db): number {
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM completed_rounds').get() as { id: number };
  return row.id;
}

export function findUserById(db: Db, id: string): UserRow | undefined {
  const row = db
    .prepare(
      `SELECT id, alias, points_base AS pointsBase, points_bonus AS pointsBonus, rounds_done AS roundsDone
         FROM users WHERE id = ?`,
    )
    .get(id);
  return row as UserRow | undefined;
}

// ---------------------------------------------------------------- demo database (scripts/demo.ts)

/** Marks a SQLite file as the demo database (PRAGMA application_id), so a reset can check it. */
export const DEMO_APPLICATION_ID = 0x4d41_4459; // "MADY"

export function applicationId(db: Db): number {
  return (db.prepare('PRAGMA application_id').get() as { application_id: number }).application_id;
}

export function markAsDemo(db: Db): void {
  db.exec(`PRAGMA application_id = ${DEMO_APPLICATION_ID}`);
}

/** Adds a fictional demo user with a starting history. Returns false if the id already exists (left untouched). */
export function insertDemoUser(db: Db, user: UserRow & { tokenHash: string }): boolean {
  const { changes } = db
    .prepare(
      `INSERT OR IGNORE INTO users (id, token_hash, alias, points_base, points_bonus, rounds_done)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(user.id, user.tokenHash, user.alias, user.pointsBase, user.pointsBonus, user.roundsDone);
  return changes === 1;
}

/** Gives an existing user a new token (only the hash is stored). Progress is not touched. */
export function setTokenHash(db: Db, id: string, tokenHash: string): void {
  db.prepare('UPDATE users SET token_hash = ? WHERE id = ?').run(tokenHash, id);
}

export function findTokenHash(db: Db, id: string): string | undefined {
  return (db.prepare('SELECT token_hash AS hash FROM users WHERE id = ?').get(id) as { hash: string } | undefined)?.hash;
}

/** Debrief rating: a partner's stars (0–5) become a bonus of stars x 2. Ratings never deduct points. */
export function addRatingBonus(db: Db, userId: string, bonus: number): void {
  db.prepare('UPDATE users SET points_bonus = points_bonus + ? WHERE id = ?').run(bonus, userId);
}

export function insertReport(
  db: Db,
  report: { reporterId: string; reportedId: string | null; reason: string; transcript: string },
): void {
  db.prepare('INSERT INTO reports (reporter_id, reported_id, reason, transcript) VALUES (?, ?, ?, ?)')
    .run(report.reporterId, report.reportedId, report.reason, report.transcript);
}

// ---------------------------------------------------------------- Home header (streak, profile)

/** Distinct Singapore-time dates (YYYY-MM-DD) on which the user completed a round, newest first. */
export function practiceDays(db: Db, userId: string, limit = 400): string[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT date(completed_at, '+8 hours') AS day FROM completed_rounds
        WHERE listener_id = ? OR talker_id = ? ORDER BY day DESC LIMIT ?`,
    )
    .all(userId, userId, limit) as { day: string }[];
  return rows.map((row) => row.day);
}

/** When the identity was created, as an ISO 8601 UTC timestamp. */
export function joinedAt(db: Db, userId: string): string | undefined {
  const row = db.prepare('SELECT created_at AS at FROM users WHERE id = ?').get(userId) as { at: string } | undefined;
  return row && `${row.at.replace(' ', 'T')}Z`; // SQLite's datetime('now') is UTC without the T and Z
}

// ---------------------------------------------------------------- app content (src/content.ts)

/** True once the content tables have been filled at least once. */
export function hasContent(db: Db): boolean {
  return Boolean(db.prepare('SELECT 1 FROM content_text LIMIT 1').get());
}

/**
 * Replaces all app content in one transaction: readers see either the old content or the new,
 * never a mix, and a bad seed file leaves the old content in place.
 */
export function replaceContent(db: Db, content: { home: HomeContent; strategies: StrategiesContent; support: SupportDirectory }): void {
  const { home, strategies, support } = content;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('DELETE FROM strategies; DELETE FROM strategy_topics; DELETE FROM support_crisis; DELETE FROM support_services; DELETE FROM content_text;');
    const text = db.prepare('INSERT INTO content_text (key, value) VALUES (?, ?)');
    text.run('strategies.label', strategies.copy.label);
    text.run('strategies.heading', strategies.copy.heading);
    text.run('strategies.helpNote', strategies.copy.helpNote);
    text.run('support.checkedOn', support.checkedOn);
    for (const [part, line] of Object.entries(home.greetings)) text.run(`home.greeting.${part}`, line);
    text.run('home.profileNote', home.profileNote);

    const topic = db.prepare('INSERT INTO strategy_topics (id, label, sort) VALUES (?, ?, ?)');
    strategies.topics.forEach((t, i) => topic.run(t.id, t.label, i));
    const strategy = db.prepare(
      `INSERT INTO strategies (id, topic_id, sort, kicker, title, summary, minutes, icon, tint, intro, steps)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    strategies.strategies.forEach((s, i) =>
      strategy.run(s.id, s.topic, i, s.kicker, s.title, s.summary, s.minutes, s.icon, s.tint, s.intro, JSON.stringify(s.steps)),
    );

    const crisis = db.prepare('INSERT INTO support_crisis (sort, name, detail, actions, source) VALUES (?, ?, ?, ?, ?)');
    support.crisis.forEach((c, i) => crisis.run(i, c.name, c.detail, JSON.stringify(c.actions), c.source));
    const service = db.prepare(
      `INSERT INTO support_services (id, sort, name, type, who, cost, status, area, inst, reach, url, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    support.services.forEach((s, i) =>
      service.run(s.id, i, s.name, s.type, s.who, s.cost, JSON.stringify(s.status), JSON.stringify(s.area), s.inst, s.reach, s.url, s.source),
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function contentText(db: Db): Map<string, string> {
  const rows = db.prepare('SELECT key, value FROM content_text').all() as { key: string; value: string }[];
  return new Map(rows.map((row) => [row.key, row.value]));
}

export function readHome(db: Db): HomeContent {
  const text = contentText(db);
  const line = (key: string) => text.get(key) ?? '';
  return {
    greetings: {
      morning: line('home.greeting.morning'),
      afternoon: line('home.greeting.afternoon'),
      evening: line('home.greeting.evening'),
      night: line('home.greeting.night'),
    },
    profileNote: line('home.profileNote'),
  };
}

export function readStrategies(db: Db): StrategiesContent {
  const text = contentText(db);
  const topics = db.prepare('SELECT id, label FROM strategy_topics ORDER BY sort').all() as { id: string; label: string }[];
  const rows = db
    .prepare(
      `SELECT id, topic_id AS topic, kicker, title, summary, minutes, icon, tint, intro, steps
         FROM strategies ORDER BY sort`,
    )
    .all() as (Omit<StrategiesContent['strategies'][number], 'steps'> & { steps: string })[];
  return {
    copy: {
      label: text.get('strategies.label') ?? '',
      heading: text.get('strategies.heading') ?? '',
      helpNote: text.get('strategies.helpNote') ?? '',
    },
    topics: topics.map((t) => ({ ...t })),
    strategies: rows.map((row) => ({ ...row, steps: JSON.parse(row.steps) as string[] })),
  };
}

export function readSupportDirectory(db: Db): SupportDirectory {
  const crisis = db.prepare('SELECT name, detail, actions, source FROM support_crisis ORDER BY sort').all() as Record<string, string>[];
  const services = db
    .prepare('SELECT id, name, type, who, cost, status, area, inst, reach, url, source FROM support_services ORDER BY sort')
    .all() as Record<string, string | null>[];
  return {
    checkedOn: contentText(db).get('support.checkedOn') ?? '',
    crisis: crisis.map((c) => ({ name: c.name, detail: c.detail, actions: JSON.parse(c.actions), source: c.source })),
    services: services.map((s) => ({
      id: s.id!, name: s.name!, type: s.type as never, who: s.who!, cost: s.cost as never,
      status: JSON.parse(s.status!), area: JSON.parse(s.area!), inst: s.inst as never,
      reach: s.reach!, url: s.url!, source: s.source!,
    })),
  };
}
