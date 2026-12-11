/*
 * Database migration tests: a database made by an older version of the app must upgrade
 * cleanly, keep its data, and not be migrated twice.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from '../src/db.ts';

const tempDirs: string[] = [];
function tempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindally-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'test.sqlite');
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('migrations', () => {
  it('upgrades a step-1 database (made before migrations) and keeps its users', () => {
    const file = tempDbPath();
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE users (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, alias TEXT NOT NULL,
      points_base INTEGER NOT NULL DEFAULT 0, points_bonus INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    old.prepare('INSERT INTO users (id, token_hash, alias, points_base) VALUES (?, ?, ?, ?)').run('u1', 'h1', 'Calm Otter', 60);
    old.close();

    const db = openDb(file);
    const row = db.prepare('SELECT alias, points_base AS base, rounds_done AS rounds FROM users').get();
    expect(row).toEqual({ alias: 'Calm Otter', base: 60, rounds: 0 });
    db.close();
  });

  it('is safe to open the same database again', () => {
    const file = tempDbPath();
    const version = (db: ReturnType<typeof openDb>) =>
      (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    const first = openDb(file);
    const migrated = version(first);
    first.close();
    const db = openDb(file); // would throw "duplicate column" if migration 2 ran twice
    expect(version(db)).toBe(migrated); // opening again runs nothing new
    expect(migrated).toBeGreaterThanOrEqual(8); // 6: session_starts (limits), 7: real_world_steps, 8: report review and retention
    db.close();
  });

  it('repairs a database that ran migrations 11 and 12 before their later tables were added', () => {
    const file = tempDbPath();
    const first = openDb(file);
    // Recreate the broken state: version 12, but without the two tables added to 11 and 12 later.
    first.exec('DROP TABLE practice_restrictions; DROP TABLE conduct_appeals; PRAGMA user_version = 12');
    first.close();
    const db = openDb(file); // migration 13 adds them back
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => (r as { name: string }).name);
    expect(tables).toEqual(expect.arrayContaining(['practice_restrictions', 'conduct_appeals']));
    expect(() => db.prepare('SELECT 1 FROM practice_restrictions WHERE user_id = ?').get('u1')).not.toThrow();
    db.close();
  });
});
