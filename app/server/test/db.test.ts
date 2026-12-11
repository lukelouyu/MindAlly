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
    openDb(file).close();
    const db = openDb(file); // would throw "duplicate column" if migration 2 ran twice
    const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
    expect(user_version).toBe(6); // migration 6 added session_starts (session limits);
    db.close();
  });
});
