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
import {
  BASE_POINTS, CHECK_IN_AFTER_DAYS, CONDUCT_HOLD_MS, type AboutContent, type CheckInOutcome, type HomeContent, type PendingStep, type RealWorldAction, type StrategiesContent,
  type SupportDirectory,
} from './protocol.ts';
import type { PracticeMessage, ReportDetail, ReportOutcome, ReportReason, ReportSummary } from './protocol.ts';
import type { AccountAuditAction, AccountAuditEntry, AccountInfo, AdminAccount, SchoolLevel } from './protocol.ts';

/** The open SQLite connection. Every query in the server goes through one of these. */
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
  // 7: the one real-world step a learner chose after practice, and their answer to the 1-week
  //    check-in (pitch slide 10). Fixed ids only: no free text, no names, no chat content.
  //    The partial UNIQUE index allows at most one open step (no outcome yet) per learner.
  `CREATE TABLE IF NOT EXISTS real_world_steps (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id     TEXT NOT NULL REFERENCES users(id),
     action      TEXT NOT NULL CHECK (action IN ('check_in', 'invite', 'share_support')),
     chosen_at   TEXT NOT NULL,
     due_at      TEXT NOT NULL,
     outcome     TEXT CHECK (outcome IN ('did_it', 'tried', 'no_chance', 'skipped')),
     answered_at TEXT
   );
   CREATE UNIQUE INDEX IF NOT EXISTS real_world_steps_one_open ON real_world_steps (user_id) WHERE outcome IS NULL`,
  // 8: moderator review of reports (moderator console) and the retention rule. A report is
  //    'open' until a moderator records an outcome. transcript_deleted_at is set when the
  //    retention rule empties the transcript; the row stays, with no chat text, so the decision
  //    is still on record.
  `ALTER TABLE reports ADD COLUMN status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed'));
   ALTER TABLE reports ADD COLUMN outcome TEXT;
   ALTER TABLE reports ADD COLUMN reviewed_at TEXT;
   ALTER TABLE reports ADD COLUMN reviewer TEXT;
   ALTER TABLE reports ADD COLUMN transcript_deleted_at TEXT;
   CREATE INDEX IF NOT EXISTS reports_by_status ON reports (status, id)`,
  // 9: optional accounts (src/account.ts). One account per anonymous identity, so points, rounds
  //    and streak carry over. A made-up username (unique, case ignored), an scrypt password hash
  //    and an optional school level; no real name, no email. device_tokens holds the tokens of
  //    other devices the learner signed in on (SHA-256 hashes only, like users.token_hash).
  `CREATE TABLE IF NOT EXISTS accounts (
     user_id       TEXT PRIMARY KEY REFERENCES users(id),
     username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
     password_hash TEXT NOT NULL,
     school_level  TEXT CHECK (school_level IN ('sec', 'jc', 'poly', 'uni', 'work')),
     created_at    TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS device_tokens (
     token_hash TEXT PRIMARY KEY,
     user_id    TEXT NOT NULL REFERENCES users(id),
     created_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS device_tokens_by_user ON device_tokens (user_id)`,
  // 10: the account tracker for admins (src/accountAdmin.ts). locked_at: set while an admin has
  //     locked the account (no sign-in). must_change_password: 1 after an admin set a temporary
  //     password. account_audit records every admin change: who, when, which identity, what kind
  //     and which fields. Never a password, and never the old or new username, so a deleted
  //     account leaves no username behind.
  `ALTER TABLE accounts ADD COLUMN locked_at TEXT;
   ALTER TABLE accounts ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1));
   ALTER TABLE accounts ADD COLUMN last_sign_in_at TEXT;
   CREATE TABLE IF NOT EXISTS account_audit (
     id      INTEGER PRIMARY KEY AUTOINCREMENT,
     at      TEXT NOT NULL,
     admin   TEXT NOT NULL,
     user_id TEXT NOT NULL REFERENCES users(id),
     action  TEXT NOT NULL CHECK (action IN ('edit', 'temp_password', 'lock', 'unlock', 'delete')),
     fields  TEXT
   );
   CREATE INDEX IF NOT EXISTS account_audit_by_user ON account_audit (user_id, id)`,
  // 11: foundational learning, scoped to the version of the draft content and assessment.
  `CREATE TABLE learning_progress (
     user_id TEXT NOT NULL REFERENCES users(id),
     version INTEGER NOT NULL,
     lessons INTEGER NOT NULL DEFAULT 0,
     score INTEGER,
     passed INTEGER NOT NULL DEFAULT 0 CHECK (passed IN (0, 1)),
     PRIMARY KEY (user_id, version)
   );
   CREATE TABLE practice_restrictions (
     user_id TEXT PRIMARY KEY REFERENCES users(id),
     until_ms INTEGER NOT NULL
   )`,
  // 12: paired draft assessments and durable learner-controlled blocks.
  `CREATE TABLE practice_measurement (
     user_id TEXT NOT NULL REFERENCES users(id),
     version INTEGER NOT NULL,
     baseline INTEGER NOT NULL CHECK (baseline BETWEEN 0 AND 6),
     follow_up INTEGER CHECK (follow_up BETWEEN 0 AND 6),
     round_at_baseline INTEGER NOT NULL,
     PRIMARY KEY (user_id, version)
   );
   CREATE TABLE practice_blocks (
     learner_id TEXT NOT NULL REFERENCES users(id),
     blocked_id TEXT NOT NULL REFERENCES users(id),
     CHECK (learner_id <> blocked_id),
     PRIMARY KEY (learner_id, blocked_id)
   );
   CREATE TABLE conduct_appeals (
     hold_report_id INTEGER PRIMARY KEY REFERENCES reports(id),
     appeal_report_id INTEGER NOT NULL UNIQUE REFERENCES reports(id)
   )`,
  // 13: repair. practice_restrictions and conduct_appeals were added to migrations 11 and 12 after
  //     some databases had already run those steps, so those databases never got the tables (and
  //     the server crashed on the first practice). IF NOT EXISTS makes this a no-op elsewhere.
  //     Rule from now on: never edit a migration that has shipped; add a new one at the end.
  `CREATE TABLE IF NOT EXISTS practice_restrictions (
     user_id TEXT PRIMARY KEY REFERENCES users(id),
     until_ms INTEGER NOT NULL
   );
   CREATE TABLE IF NOT EXISTS conduct_appeals (
     hold_report_id INTEGER PRIMARY KEY REFERENCES reports(id),
     appeal_report_id INTEGER NOT NULL UNIQUE REFERENCES reports(id)
   )`,
];

/** Practice limits from the pitch (slide 15): per rolling five-hour window, at most 5 sessions, 2 of them in Friend Mode. */
export const SESSION_LIMITS = { windowMs: 5 * 60 * 60_000, sessions: 5, friend: 2 };
/**
 * The shape of the practice limits: rolling window length, sessions allowed, Friend Mode sessions allowed.
 */
export type SessionLimits = typeof SESSION_LIMITS;
/** No limits: for local development and testing only (SESSION_LIMITS=off with `npm run dev`). */
export const NO_SESSION_LIMITS: SessionLimits = { ...SESSION_LIMITS, sessions: Infinity, friend: Infinity };

/** How much of the practice limits a learner has used in the current rolling window. */
export interface SessionUsage {
  used: number; // sessions started in the current window
  friend: number; // of those, Friend Mode sessions
  oldestAt: string | null; // when the oldest counted session started (the window frees a slot 5 hours later)
  oldestFriendAt: string | null; // the same for Friend Mode sessions only
}

/**
 * Counts the learner's practice sessions that started inside the rolling window.
 *
 * @param db Open database.
 * @param userId Learner's identity id.
 * @param limits Limits to measure against; tests pass shorter windows.
 * @param now Current time in milliseconds; a parameter so tests can control the clock.
 * @returns Sessions used, Friend Mode sessions used, and the oldest start time of each.
 */
export function sessionUsage(db: Db, userId: string, limits: SessionLimits = SESSION_LIMITS, now = Date.now()): SessionUsage {
  const since = new Date(now - limits.windowMs).toISOString(); // same format as started_at, so text order is time order
  const row = db
    .prepare(
      `SELECT COUNT(*) AS used, COALESCE(SUM(mode = 'friend'), 0) AS friend, MIN(started_at) AS oldestAt,
              MIN(CASE WHEN mode = 'friend' THEN started_at END) AS oldestFriendAt
         FROM session_starts WHERE user_id = ? AND started_at > ?`,
    )
    .get(userId, since) as { used: number; friend: number; oldestAt: string | null; oldestFriendAt: string | null };
  return { used: Number(row.used), friend: Number(row.friend), oldestAt: row.oldestAt, oldestFriendAt: row.oldestFriendAt };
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

// ---------------------------------------------------------------- real-world step and 1-week check-in

/** How long after choosing a step Home asks how it went. */
export const CHECK_IN_DELAY_MS = CHECK_IN_AFTER_DAYS * 24 * 60 * 60_000;

/**
 * The learner's open step (chosen, not yet answered), or null. `now` is the server's clock; tests
 * pass another time to check the 7-day gate without waiting a week.
 */
export function pendingStep(db: Db, userId: string, now = Date.now()): PendingStep | null {
  const row = db
    .prepare(
      `SELECT action, chosen_at AS chosenAt, due_at AS dueAt
         FROM real_world_steps WHERE user_id = ? AND outcome IS NULL`,
    )
    .get(userId) as { action: RealWorldAction; chosenAt: string; dueAt: string } | undefined;
  if (!row) return null;
  return { ...row, due: Date.parse(row.dueAt) <= now };
}

/**
 * Saves the step the learner chose after practice. A learner has at most one open step: while one
 * is open this changes nothing and returns null, so practising again never pushes the check-in back.
 */
export function chooseStep(db: Db, userId: string, action: RealWorldAction, now = Date.now()): PendingStep | null {
  const chosenAt = new Date(now).toISOString();
  const dueAt = new Date(now + CHECK_IN_DELAY_MS).toISOString();
  // One statement, so two requests at once can't both insert (the UNIQUE index is the backstop).
  const { changes } = db
    .prepare(
      `INSERT INTO real_world_steps (user_id, action, chosen_at, due_at)
       SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM real_world_steps WHERE user_id = ? AND outcome IS NULL)`,
    )
    .run(userId, action, chosenAt, dueAt, userId);
  return changes === 1 ? { action, chosenAt, dueAt, due: false } : null;
}

/**
 * Saves the answer to the check-in and closes the step, so a new one can be chosen next practice.
 * Returns 'none' when there is no open step, 'not_due' before the 7 days have passed.
 */
export function answerCheckIn(db: Db, userId: string, outcome: CheckInOutcome, now = Date.now()): 'saved' | 'none' | 'not_due' {
  const nowIso = new Date(now).toISOString(); // same format as due_at, so text order is time order
  const { changes } = db
    .prepare(
      `UPDATE real_world_steps SET outcome = ?, answered_at = ?
        WHERE user_id = ? AND outcome IS NULL AND due_at <= ?`,
    )
    .run(outcome, nowIso, userId, nowIso);
  if (changes === 1) return 'saved';
  return pendingStep(db, userId, now) ? 'not_due' : 'none';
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

/**
 * Opens (creating if needed) the SQLite database and brings its schema up to date.
 *
 * Runs every migration newer than `PRAGMA user_version`, each in its own transaction.
 *
 * @param file Path to the database file, or `:memory:` for tests.
 * @returns The open database.
 */
export function openDb(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;'); // lets reads continue while a write happens
  db.exec('PRAGMA busy_timeout = 5000;'); // another process (e.g. the demo load test) may be writing: wait, don't fail
  migrate(db);
  return db;
}

/** Saves a new anonymous identity. Only the hash of its token is stored. */
export function insertUser(db: Db, user: { id: string; tokenHash: string; alias: string }): void {
  db.prepare('INSERT INTO users (id, token_hash, alias) VALUES (?, ?, ?)').run(user.id, user.tokenHash, user.alias);
}

/** The user a device token belongs to: the identity's own token, or a device signed in to its account. */
export function findUserByTokenHash(db: Db, tokenHash: string): UserRow | undefined {
  const row = db
    .prepare(
      `SELECT id, alias, points_base AS pointsBase, points_bonus AS pointsBonus, rounds_done AS roundsDone
         FROM users
        WHERE token_hash = ? OR id = (SELECT user_id FROM device_tokens WHERE token_hash = ?)`,
    )
    .get(tokenHash, tokenHash);
  return row as UserRow | undefined;
}

/**
 * Gives both learners the base points for starting a practice.
 *
 * @param db Open database.
 * @param firstUserId One learner in the room.
 * @param secondUserId The other learner.
 */
export function awardPracticePoints(db: Db, firstUserId: string, secondUserId: string): void {
  db.prepare('UPDATE users SET points_base = points_base + ? WHERE id IN (?, ?)')
    .run(BASE_POINTS, firstUserId, secondUserId);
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

/** Finds a learner by identity id, or `undefined` if there is none. */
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

/** Reads SQLite's `application_id`, which marks the demo database. */
export function applicationId(db: Db): number {
  return (db.prepare('PRAGMA application_id').get() as { application_id: number }).application_id;
}

/** Marks this file as the demo database, so demo scripts can refuse any other file. */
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

/** Returns the stored token hash for an identity, or `undefined` if the identity does not exist. */
export function findTokenHash(db: Db, id: string): string | undefined {
  return (db.prepare('SELECT token_hash AS hash FROM users WHERE id = ?').get(id) as { hash: string } | undefined)?.hash;
}

/** Debrief rating: a partner's stars (0–5) become a bonus of stars x 2. Ratings never deduct points. */
export function addRatingBonus(db: Db, userId: string, bonus: number): void {
  db.prepare('UPDATE users SET points_bonus = points_bonus + ? WHERE id = ?').run(bonus, userId);
}

/** Stops `partnerId` from being paired with `learnerId` again. Blocking twice changes nothing. */
export function blockPracticePartner(db: Db, learnerId: string, partnerId: string): void {
  db.prepare('INSERT OR IGNORE INTO practice_blocks (learner_id, blocked_id) VALUES (?, ?)').run(learnerId, partnerId);
}

/** Lists the learners that `userId` has blocked, by alias, for Settings. */
export function listPracticeBlocks(db: Db, userId: string) {
  return db.prepare(`SELECT u.id, u.alias FROM practice_blocks b JOIN users u ON u.id = b.blocked_id
    WHERE b.learner_id = ? ORDER BY u.alias, u.id`).all(userId) as { id: string; alias: string }[];
}

/** Undoes a block, so the two learners can be paired again. */
export function removePracticeBlock(db: Db, userId: string, blockedId: string): void {
  db.prepare('DELETE FROM practice_blocks WHERE learner_id = ? AND blocked_id = ?').run(userId, blockedId);
}

/**
 * Checks whether two learners may be paired.
 *
 * @returns `false` when either learner has blocked the other.
 */
export function canPair(db: Db, a: string, b: string): boolean {
  return !db.prepare(`SELECT 1 FROM practice_blocks WHERE (learner_id = ? AND blocked_id = ?)
    OR (learner_id = ? AND blocked_id = ?)`).get(a, b, b, a);
}

/**
 * Reports whether the learner's latest conduct hold can still be appealed.
 *
 * @returns `available` when a hold exists and has no appeal yet; `status` of any existing appeal.
 */
export function conductAppeal(db: Db, userId: string) {
  const row = db.prepare(`SELECT hold.id, appeal.status
    FROM reports hold LEFT JOIN conduct_appeals link ON link.hold_report_id = hold.id
    LEFT JOIN reports appeal ON appeal.id = link.appeal_report_id
    WHERE hold.reported_id = ? AND hold.reason = 'automated_abuse' ORDER BY hold.id DESC LIMIT 1`)
    .get(userId) as { id: number; status: 'open' | 'reviewed' | null } | undefined;
  return { available: Boolean(row && row.status === null), status: row?.status ?? null };
}

/**
 * Queues a moderator review of the learner's latest conduct hold.
 *
 * Runs in one transaction so two quick taps cannot create two appeals.
 *
 * @returns `true` when an appeal was created, `false` when none was available.
 */
export function requestConductAppeal(db: Db, userId: string, now = Date.now()): boolean {
  db.exec('BEGIN IMMEDIATE');
  try {
    const hold = db.prepare(`SELECT id FROM reports WHERE reported_id = ? AND reason = 'automated_abuse'
      ORDER BY id DESC LIMIT 1`).get(userId) as { id: number } | undefined;
    if (!hold || !conductAppeal(db, userId).available) {
      db.exec('COMMIT');
      return false;
    }
    const appeal = insertReport(db, { reporterId: userId, reportedId: userId, reason: 'conduct_appeal', transcript: '[]' }, now);
    db.prepare('INSERT INTO conduct_appeals (hold_report_id, appeal_report_id) VALUES (?, ?)').run(hold.id, appeal);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Checks whether the learner is still under a conduct hold at time `now`. */
export function isPracticeRestricted(db: Db, userId: string, now = Date.now()): boolean {
  return Boolean(db.prepare('SELECT 1 FROM practice_restrictions WHERE user_id = ? AND until_ms > ?').get(userId, now));
}

/** A temporary hold and a review record without retaining the held message. */
export function recordConductHold(db: Db, userId: string, now = Date.now()): void {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO practice_restrictions (user_id, until_ms) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET until_ms = MAX(practice_restrictions.until_ms, excluded.until_ms)`)
      .run(userId, now + CONDUCT_HOLD_MS);
    insertReport(db, { reporterId: userId, reportedId: userId, reason: 'automated_abuse', transcript: '[]' }, now);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/**
 * Saves a report with its transcript.
 *
 * @param now Report time; a parameter so tests can control the clock.
 * @returns The new report's id.
 */
export function insertReport(
  db: Db,
  report: { reporterId: string; reportedId: string | null; reason: string; transcript: string },
  now = Date.now(),
): number {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO reports (reporter_id, reported_id, reason, transcript, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(report.reporterId, report.reportedId, report.reason, report.transcript, new Date(now).toISOString());
  return Number(lastInsertRowid);
}

// ---------------------------------------------------------------- moderation (moderator console)

/**
 * How long a report's transcript (the saved chat messages) is kept. Reviewed: counted from the
 * review. Never reviewed: counted from the report, a longer cap so a busy week can't lose a report
 * before anyone sees it, but nothing is kept forever. The rest of the row (reason, aliases,
 * outcome) has no chat text and stays. See README "Reports and moderation".
 */
export const REPORT_RETENTION = { reviewedDays: 30, openDays: 90 };
/** How long report transcripts are kept: after review, and when never reviewed. */
export type ReportRetention = typeof REPORT_RETENTION;
const DAY_MS = 24 * 60 * 60_000;

/** Reports made before migration 7 have SQLite's "YYYY-MM-DD HH:MM:SS" (UTC); newer ones ISO 8601. */
function toIso(time: string): string {
  return time.includes('T') ? time : `${time.replace(' ', 'T')}Z`;
}

const REPORT_COLUMNS = `
  r.id, r.created_at AS createdAt, r.reason, CASE WHEN r.reason = 'automated_abuse' THEN 'Automatic safety check' ELSE reporter.alias END AS reporter, reported.alias AS reported,
  json_array_length(r.transcript) AS messageCount, r.status, r.outcome, r.reviewed_at AS reviewedAt,
  r.reviewer, r.transcript, r.transcript_deleted_at AS transcriptDeletedAt
  FROM reports r
  JOIN users reporter ON reporter.id = r.reporter_id
  LEFT JOIN users reported ON reported.id = r.reported_id`;

interface ReportRow {
  id: number; createdAt: string; reason: ReportReason; reporter: string; reported: string | null;
  messageCount: number; status: 'open' | 'reviewed'; outcome: ReportOutcome | null; reviewedAt: string | null;
  reviewer: string | null; transcript: string; transcriptDeletedAt: string | null;
}

function toSummary(row: ReportRow): ReportSummary {
  return {
    id: row.id, createdAt: toIso(row.createdAt), reason: row.reason,
    reporter: row.reporter, reported: row.reported, messageCount: Number(row.messageCount),
  };
}

/** Open reports, oldest first, so the longest-waiting report is reviewed first. */
export function listOpenReports(db: Db): ReportSummary[] {
  const rows = db.prepare(`SELECT ${REPORT_COLUMNS} WHERE r.status = 'open' ORDER BY r.id`).all() as unknown as ReportRow[];
  return rows.map(toSummary);
}

/**
 * Loads one report with its transcript for the moderator console.
 *
 * @returns The report, with when its transcript will be or was deleted; `undefined` if no such report.
 */
export function getReport(db: Db, id: number, retention: ReportRetention = REPORT_RETENTION): ReportDetail | undefined {
  const row = db.prepare(`SELECT ${REPORT_COLUMNS} WHERE r.id = ?`).get(id) as ReportRow | undefined;
  if (!row) return undefined;
  const deleted = row.transcriptDeletedAt !== null;
  const from = row.status === 'reviewed' && row.reviewedAt ? row.reviewedAt : toIso(row.createdAt);
  const days = row.status === 'reviewed' ? retention.reviewedDays : retention.openDays;
  return {
    ...toSummary(row),
    ...(row.reason === 'conduct_appeal' ? {
      originalHoldId: (db.prepare('SELECT hold_report_id AS id FROM conduct_appeals WHERE appeal_report_id = ?').get(id) as { id: number } | undefined)?.id,
    } : {}),
    messageCount: deleted ? 0 : Number(row.messageCount),
    status: row.status,
    outcome: row.outcome,
    reviewedAt: row.reviewedAt,
    reviewer: row.reviewer,
    transcript: deleted ? null : (JSON.parse(row.transcript) as PracticeMessage[]),
    transcriptDeletesAt: deleted ? null : new Date(Date.parse(from) + days * DAY_MS).toISOString(),
  };
}

/**
 * Records a moderator's decision. Only an open report can be reviewed, so a second moderator
 * can't silently overwrite the first one's outcome.
 */
export function reviewReport(
  db: Db,
  review: { id: number; outcome: ReportOutcome; reviewer: string },
  now = Date.now(),
): 'reviewed' | 'not_found' | 'already_reviewed' {
  const { changes } = db
    .prepare(`UPDATE reports SET status = 'reviewed', outcome = ?, reviewed_at = ?, reviewer = ? WHERE id = ? AND status = 'open'`)
    .run(review.outcome, new Date(now).toISOString(), review.reviewer, review.id);
  if (changes === 1) return 'reviewed';
  return db.prepare('SELECT 1 FROM reports WHERE id = ?').get(review.id) ? 'already_reviewed' : 'not_found';
}

/**
 * The retention rule: empties the transcripts whose time is up (see REPORT_RETENTION).
 * Returns how many transcripts were deleted. julianday() compares both time formats correctly.
 */
export function deleteExpiredReportTranscripts(db: Db, retention: ReportRetention = REPORT_RETENTION, now = Date.now()): number {
  const reviewedBefore = new Date(now - retention.reviewedDays * DAY_MS).toISOString();
  const openBefore = new Date(now - retention.openDays * DAY_MS).toISOString();
  const { changes } = db
    .prepare(
      `UPDATE reports SET transcript = '[]', transcript_deleted_at = ?
        WHERE transcript_deleted_at IS NULL
          AND ((status = 'reviewed' AND julianday(reviewed_at) <= julianday(?))
            OR (status = 'open' AND julianday(created_at) <= julianday(?)))`,
    )
    .run(new Date(now).toISOString(), reviewedBefore, openBefore);
  return Number(changes);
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

// ---------------------------------------------------------------- optional accounts (src/account.ts)

/** An account as stored, including the password hash. Never send this to a client. */
export interface AccountRow extends AccountInfo {
  userId: string;
  passwordHash: string;
  lockedAt: string | null; // set while an admin has locked the account
  lastSignInAt: string | null;
}

const ACCOUNT_COLUMNS = `user_id AS userId, username, password_hash AS passwordHash, school_level AS schoolLevel,
                         created_at AS createdAt, must_change_password AS mustChangePassword, locked_at AS lockedAt,
                         last_sign_in_at AS lastSignInAt`;

/** SQLite has no booleans: must_change_password comes back as 0 or 1. */
function toAccountRow(row: unknown): AccountRow | undefined {
  if (!row) return undefined;
  const r = row as AccountRow & { mustChangePassword: number | boolean };
  return { ...r, mustChangePassword: Boolean(r.mustChangePassword) };
}

/** Finds the account linked to an identity, or `undefined` for a guest. */
export function findAccountByUserId(db: Db, userId: string): AccountRow | undefined {
  return toAccountRow(db.prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE user_id = ?`).get(userId));
}

/** Case ignored: "CalmOtter" and "calmotter" are the same account. */
export function findAccountByUsername(db: Db, username: string): AccountRow | undefined {
  return toAccountRow(db.prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE username = ?`).get(username));
}

/**
 * Creates the account for an existing identity, which keeps its points, rounds and streak.
 * Returns 'taken' when the username is in use, 'exists' when this identity already has an account.
 */
export function insertAccount(
  db: Db,
  account: { userId: string; username: string; passwordHash: string; schoolLevel: SchoolLevel | null },
  now = Date.now(),
): 'created' | 'taken' | 'exists' {
  // One statement each, and the UNIQUE constraints decide, so two requests at once can't both win.
  const { changes } = db
    .prepare(
      `INSERT OR IGNORE INTO accounts (user_id, username, password_hash, school_level, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(account.userId, account.username, account.passwordHash, account.schoolLevel, new Date(now).toISOString());
  if (changes === 1) return 'created';
  return findAccountByUserId(db, account.userId) ? 'exists' : 'taken';
}

/** Changes the username and/or school level. Returns false when the new username is taken. */
export function updateAccount(db: Db, userId: string, changes: { username?: string; schoolLevel?: SchoolLevel | null }): boolean {
  const current = findAccountByUserId(db, userId);
  if (!current) return false;
  const username = changes.username ?? current.username;
  const schoolLevel = changes.schoolLevel === undefined ? current.schoolLevel : changes.schoolLevel;
  // OR IGNORE: if another account has the username (UNIQUE), nothing changes and `changes` is 0.
  const result = db
    .prepare('UPDATE OR IGNORE accounts SET username = ?, school_level = ? WHERE user_id = ?')
    .run(username, schoolLevel, userId);
  return result.changes === 1;
}

/** The learner's own new password: also ends "must change password" after a temporary one. */
export function setPasswordHash(db: Db, userId: string, passwordHash: string): void {
  db.prepare('UPDATE accounts SET password_hash = ?, must_change_password = 0 WHERE user_id = ?').run(passwordHash, userId);
}

/** Records the time of a successful sign-in, shown in the admin tracker. */
export function recordSignIn(db: Db, userId: string, now = Date.now()): void {
  db.prepare('UPDATE accounts SET last_sign_in_at = ? WHERE user_id = ?').run(new Date(now).toISOString(), userId);
}

/** Gives the alias a learner picked in settings (always one generated by identity.ts, never free text). */
export function setAlias(db: Db, userId: string, alias: string): void {
  db.prepare('UPDATE users SET alias = ? WHERE id = ?').run(alias, userId);
}

/** Lets another device act as this user (after signing in). Only the token's hash is stored. */
export function addDeviceToken(db: Db, userId: string, tokenHash: string, now = Date.now()): void {
  db.prepare('INSERT INTO device_tokens (token_hash, user_id, created_at) VALUES (?, ?, ?)')
    .run(tokenHash, userId, new Date(now).toISOString());
}

/**
 * Signs a device out: its token stops working. If it was the identity's own token (the device
 * that first created it), that token is replaced by `replacementHash`, a hash nobody holds.
 */
export function revokeToken(db: Db, userId: string, tokenHash: string, replacementHash: string): void {
  db.prepare('DELETE FROM device_tokens WHERE token_hash = ? AND user_id = ?').run(tokenHash, userId);
  db.prepare('UPDATE users SET token_hash = ? WHERE id = ? AND token_hash = ?').run(replacementHash, userId, tokenHash);
}

/** Signs out every device except the one holding `keepHash` (after a password change). */
export function revokeOtherTokens(db: Db, userId: string, keepHash: string, replacementHash: string): void {
  db.prepare('DELETE FROM device_tokens WHERE user_id = ? AND token_hash <> ?').run(userId, keepHash);
  db.prepare('UPDATE users SET token_hash = ? WHERE id = ? AND token_hash <> ?').run(replacementHash, userId, keepHash);
}

// ---------------------------------------------------------------- account tracker for admins (src/accountAdmin.ts)

const ADMIN_ACCOUNT_SELECT = `
  SELECT a.user_id AS userId, a.username, u.alias, a.school_level AS schoolLevel, a.created_at AS createdAt,
         a.last_sign_in_at AS lastSignInAt, a.locked_at AS lockedAt, a.must_change_password AS mustChangePassword,
         (SELECT COUNT(*) FROM device_tokens d WHERE d.user_id = a.user_id) AS otherDevices,
         u.rounds_done AS roundsDone, u.points_base + u.points_bonus AS points
    FROM accounts a JOIN users u ON u.id = a.user_id`;

function toAdminAccount(row: unknown): AdminAccount {
  const r = row as Omit<AdminAccount, 'mustChangePassword'> & { mustChangePassword: number };
  return { ...r, mustChangePassword: Boolean(r.mustChangePassword), otherDevices: Number(r.otherDevices) };
}

/**
 * Accounts for the tracker, newest first. `search` matches part of a username or alias, case
 * ignored (instr, not LIKE, so % and _ in a search are just characters). Never a password hash.
 */
export function listAdminAccounts(db: Db, search = '', limit = 200): AdminAccount[] {
  return db
    .prepare(
      `${ADMIN_ACCOUNT_SELECT}
        WHERE ? = '' OR instr(lower(a.username), lower(?)) > 0 OR instr(lower(u.alias), lower(?)) > 0
        ORDER BY a.created_at DESC LIMIT ?`,
    )
    .all(search, search, search, limit)
    .map(toAdminAccount);
}

/** Loads one account as the admin tracker shows it, without secrets. */
export function getAdminAccount(db: Db, userId: string): AdminAccount | undefined {
  const row = db.prepare(`${ADMIN_ACCOUNT_SELECT} WHERE a.user_id = ?`).get(userId);
  return row ? toAdminAccount(row) : undefined;
}

/** Locks (a time) or unlocks (null) an account. A locked account can't sign in. */
export function setAccountLocked(db: Db, userId: string, lockedAt: string | null): void {
  db.prepare('UPDATE accounts SET locked_at = ? WHERE user_id = ?').run(lockedAt, userId);
}

/** A temporary password set by an admin: the learner is asked to choose their own after signing in. */
export function setTemporaryPassword(db: Db, userId: string, passwordHash: string): void {
  db.prepare('UPDATE accounts SET password_hash = ?, must_change_password = 1 WHERE user_id = ?').run(passwordHash, userId);
}

/** Signs out every device of this user: other devices' tokens go, the identity's own is replaced. */
export function revokeAllTokens(db: Db, userId: string, replacementHash: string): void {
  db.prepare('DELETE FROM device_tokens WHERE user_id = ?').run(userId);
  db.prepare('UPDATE users SET token_hash = ? WHERE id = ?').run(replacementHash, userId);
}

/**
 * Deletes the account (username, password hash, school level) and signs out the devices that
 * signed in to it. The anonymous identity stays, so the device that created it carries on as a
 * guest with its points and rounds; nothing links them to a username any more.
 */
export function deleteAccount(db: Db, userId: string): boolean {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM device_tokens WHERE user_id = ?').run(userId);
    const { changes } = db.prepare('DELETE FROM accounts WHERE user_id = ?').run(userId);
    db.exec('COMMIT');
    return changes === 1;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/**
 * Writes one line to the admin audit log.
 *
 * Stores which fields changed, never their old or new values or any password.
 */
export function addAccountAudit(
  db: Db,
  entry: { admin: string; userId: string; action: AccountAuditAction; fields?: string[] },
  now = Date.now(),
): void {
  db.prepare('INSERT INTO account_audit (at, admin, user_id, action, fields) VALUES (?, ?, ?, ?, ?)')
    .run(new Date(now).toISOString(), entry.admin, entry.userId, entry.action, entry.fields?.join(', ') ?? null);
}

/** Newest first; for one identity, or for everyone. Shows the alias (and the username while the account exists). */
export function listAccountAudit(db: Db, userId?: string, limit = 100): AccountAuditEntry[] {
  return db
    .prepare(
      `SELECT l.id, l.at, l.admin, l.action, l.fields, u.alias, a.username
         FROM account_audit l JOIN users u ON u.id = l.user_id LEFT JOIN accounts a ON a.user_id = l.user_id
        WHERE ? IS NULL OR l.user_id = ?
        ORDER BY l.id DESC LIMIT ?`,
    )
    .all(userId ?? null, userId ?? null, limit) as unknown as AccountAuditEntry[];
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
export function replaceContent(db: Db, content: { about: AboutContent; home: HomeContent; strategies: StrategiesContent; support: SupportDirectory }): void {
  const { about, home, strategies, support } = content;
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
    text.run('about.page', JSON.stringify(about));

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

/** Reads the About MindAlly guide, or `null` before it has been seeded. */
export function readAbout(db: Db): AboutContent | null {
  const row = db.prepare("SELECT value FROM content_text WHERE key = 'about.page'").get() as { value: string } | undefined;
  return row ? JSON.parse(row.value) as AboutContent : null;
}

/** Saves the About guide only if none is stored yet. */
export function seedMissingAbout(db: Db, about: AboutContent): void {
  db.prepare("INSERT OR IGNORE INTO content_text (key, value) VALUES ('about.page', ?)").run(JSON.stringify(about));
}

/** Reads the words for Home's green header. */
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

/** Reads the coping-strategy topics and cards, in display order. */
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

/** Reads the Find Support directory: crisis lines first, then services. */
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
