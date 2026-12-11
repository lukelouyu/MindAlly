/*
 * Demo database safety: the fixtures are the same every time, and the demo commands refuse
 * any file that is not a marked demo database (so a reset can never wipe the real one).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { markAsDemo } from '../src/db.ts';
import { demoFixtures, DemoRefusal, guardDemoFile } from '../scripts/demoFixtures.ts';

const tempDirs: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindally-demo-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('demo fixtures', () => {
  it('gives 100 users with different aliases, the same every time, including new users', () => {
    const users = demoFixtures();
    expect(users).toHaveLength(100);
    expect(new Set(users.map((u) => u.alias)).size).toBe(100);
    expect(demoFixtures()).toEqual(users); // reproducible
    expect(users.filter((u) => u.roundsDone === 0 && u.pointsBase === 0)).toHaveLength(20);
    expect(Math.max(...users.map((u) => u.roundsDone))).toBeGreaterThan(30);
  });
});

describe('demo file guard', () => {
  it('refuses the normal database, other names and unmarked files; accepts a marked demo file', () => {
    const dir = tempDir();
    const normal = path.join(dir, 'mindally.sqlite');
    expect(() => guardDemoFile(normal, normal)).toThrow(DemoRefusal);
    expect(() => guardDemoFile(path.join(dir, 'practice.sqlite'), normal)).toThrow(DemoRefusal);
    expect(() => guardDemoFile(path.join(dir, 'demo.sqlite'), path.join(dir, 'demo.sqlite'))).toThrow(DemoRefusal);

    const unmarked = path.join(dir, 'demo-copy.sqlite');
    new DatabaseSync(unmarked).close(); // e.g. the real database copied under a demo name
    expect(() => guardDemoFile(unmarked, normal)).toThrow(/not made by/);

    const marked = path.join(dir, 'demo.sqlite');
    const db = new DatabaseSync(marked);
    markAsDemo(db);
    db.close();
    expect(() => guardDemoFile(marked, normal)).not.toThrow();
    expect(() => guardDemoFile(path.join(dir, 'demo-new.sqlite'), normal)).not.toThrow(); // not made yet
  });
});
