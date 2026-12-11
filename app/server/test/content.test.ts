/*
 * App content comes from server/seed through the database, not from code.
 */
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ensureContent, readSeedFiles, seedContent } from '../src/content.ts';
import { openDb, readAbout, readStrategies, readSupportDirectory } from '../src/db.ts';
import { createApp } from '../src/index.ts';
import type { StrategiesContent } from '../src/protocol.ts';

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** A copy of the real seed files, changed by `edit`, in a temporary folder. */
function seedCopy(edit: (files: ReturnType<typeof readSeedFiles>) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindally-seed-'));
  tempDirs.push(dir);
  const files = structuredClone(readSeedFiles());
  edit(files);
  fs.writeFileSync(path.join(dir, 'about.json'), JSON.stringify(files.about));
  fs.writeFileSync(path.join(dir, 'home.json'), JSON.stringify(files.home));
  fs.writeFileSync(path.join(dir, 'strategies.json'), JSON.stringify(files.strategies));
  fs.writeFileSync(path.join(dir, 'support.json'), JSON.stringify(files.support));
  return dir;
}

describe('content seeding', () => {
  it('fills a new database from the seed files and serves it over the API', async () => {
    const db = openDb(':memory:');
    const server = createApp(db).listen(0); // createApp seeds an empty database
    await new Promise<void>((resolve) => server.once('listening', resolve));
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
      const strategies = (await (await fetch(`${base}/strategies`)).json()) as StrategiesContent;
      const seed = readSeedFiles();
      expect(strategies).toEqual(seed.strategies);
      expect(strategies.strategies.length).toBeGreaterThan(0);
      expect(await (await fetch(`${base}/support`)).json()).toEqual(seed.support);
      expect(await (await fetch(`${base}/home`)).json()).toEqual(seed.home);
      expect(await (await fetch(`${base}/about`)).json()).toEqual(seed.about);
    } finally {
      server.close();
      db.close();
    }
  });

  it('backfills About in an existing database without resetting edited content', () => {
    const db = openDb(':memory:');
    const edited = seedCopy((files) => { files.about.heading = 'Local heading'; files.home.profileNote = 'Local note'; });
    seedContent(db, edited);
    ensureContent(db);
    expect(readAbout(db)?.heading).toBe('Local heading');
    db.prepare("DELETE FROM content_text WHERE key = 'about.page'").run();
    ensureContent(db);
    expect(readAbout(db)).toEqual(readSeedFiles().about);
    expect(db.prepare("SELECT value FROM content_text WHERE key = 'home.profileNote'").get()).toEqual({ value: 'Local note' });
    db.close();
  });

  it('applies an edited seed file when the script runs again, and never on a normal start', () => {
    const db = openDb(':memory:');
    seedContent(db);
    const edited = seedCopy((files) => {
      files.strategies.copy.heading = 'Edited heading';
      files.strategies.strategies[0].summary = 'Edited card text.';
    });
    ensureContent(db); // content exists: a start never overwrites it
    seedContent(db, edited);
    const after = readStrategies(db);
    expect(after.copy.heading).toBe('Edited heading');
    expect(after.strategies[0].summary).toBe('Edited card text.');
    db.close();
  });

  it('rejects a broken seed file and keeps the previous content', () => {
    const db = openDb(':memory:');
    seedContent(db);
    const before = readSupportDirectory(db);
    const broken = seedCopy((files) => {
      files.strategies.strategies[0].topic = 'no-such-topic';
    });
    expect(() => seedContent(db, broken)).toThrow(/no-such-topic/);
    const noCrisis = seedCopy((files) => {
      files.support.crisis = [];
    });
    expect(() => seedContent(db, noCrisis)).toThrow(/crisis/);
    expect(readSupportDirectory(db)).toEqual(before);
    db.close();
  });
});
