/*
 * Demo database commands, for rehearsing the finals demo with 100 fictional users.
 *
 *   npm run demo:seed            create server/data/demo.sqlite with the 100 users (safe to rerun)
 *   npm run demo:reset           delete the demo database and seed it again (same sign-in links)
 *   npm run demo:links [-- 3 4]  sign-in links for demo users (default: users 1 and 2)
 *   npm run demo:start           run the app on the demo database: AI off, short rounds
 *
 * Every command works only on the demo file and refuses anything else (see guardDemoFile), so it
 * can never reset the normal app database. Sign-in tokens live in server/data/demo-identities.json,
 * which Git ignores; the database stores only their SHA-256 hashes, like any other user.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { findTokenHash, insertDemoUser, markAsDemo, openDb, setTokenHash } from '../src/db.ts';
import { hashToken } from '../src/identity.ts';
import {
  DEMO_CREDENTIALS, DEMO_DB, demoFixtures, DemoRefusal, guardDemoFile, type DemoCredentials,
} from './demoFixtures.ts';

const DEFAULT_ROUND_SECONDS = '60';

function readCredentials(): Map<string, string> {
  if (!fs.existsSync(DEMO_CREDENTIALS)) return new Map();
  const file = JSON.parse(fs.readFileSync(DEMO_CREDENTIALS, 'utf8')) as DemoCredentials;
  return new Map(file.users.map((user) => [user.id, user.token]));
}

/** Creates the demo database if needed and adds any missing demo users. Never changes progress. */
export function seed(): { added: number; kept: number; tokensUpdated: number } {
  guardDemoFile(DEMO_DB);
  if (!fs.existsSync(DEMO_DB)) {
    // Stamp the marker before anything else, so a half-made file still counts as a demo file.
    fs.mkdirSync(path.dirname(DEMO_DB), { recursive: true });
    const fresh = new DatabaseSync(DEMO_DB);
    markAsDemo(fresh);
    fresh.close();
  }
  const db = openDb(DEMO_DB); // the same migrations as the app
  const tokens = readCredentials();
  const result = { added: 0, kept: 0, tokensUpdated: 0 };
  const users: DemoCredentials['users'] = [];
  db.exec('BEGIN');
  try {
    demoFixtures().forEach((fixture, i) => {
      const token = tokens.get(fixture.id) ?? randomBytes(32).toString('base64url'); // 43 characters, as the app makes
      const tokenHash = hashToken(token);
      if (insertDemoUser(db, { ...fixture, tokenHash })) {
        result.added += 1;
      } else {
        result.kept += 1; // already there: progress stays exactly as it is
        if (findTokenHash(db, fixture.id) !== tokenHash) {
          // The credentials file was lost or changed: give this user the token we now hold.
          setTokenHash(db, fixture.id, tokenHash); // token only; progress untouched
          result.tokensUpdated += 1;
        }
      }
      users.push({ number: i + 1, id: fixture.id, alias: fixture.alias, token });
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.close();
  }
  const file: DemoCredentials = {
    note: 'Local demo sign-in tokens for fictional users. Do not commit or share. Made by npm run demo:seed.',
    users,
  };
  fs.writeFileSync(DEMO_CREDENTIALS, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600 });
  return result;
}

/** Deletes the demo database (never the credentials, so links keep working) and seeds again. */
function reset(newTokens: boolean) {
  guardDemoFile(DEMO_DB);
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(`${DEMO_DB}${suffix}`, { force: true });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EBUSY' || code === 'EPERM') {
        throw new DemoRefusal('The demo database is in use. Stop the running server (Ctrl+C in its window), then run this again.');
      }
      throw err;
    }
  }
  if (newTokens) fs.rmSync(DEMO_CREDENTIALS, { force: true });
  return seed();
}

function links(numbers: number[], base: string) {
  if (!fs.existsSync(DEMO_CREDENTIALS)) throw new DemoRefusal('No demo users yet. Run: npm run demo:seed');
  const { users } = JSON.parse(fs.readFileSync(DEMO_CREDENTIALS, 'utf8')) as DemoCredentials;
  for (const n of numbers) {
    const user = users.find((u) => u.number === n);
    if (!user) throw new DemoRefusal(`There is no demo user ${n}. Choose 1 to ${users.length}.`);
    console.log(`Demo user ${n}, ${user.alias}:\n  ${base}/#demo=${user.token}\n`);
  }
  console.log('Open each link in a different browser profile (or a private window). The app runs the demo only while "npm run demo:start" is running.');
}

function start() {
  if (!fs.existsSync(DEMO_DB)) report(seed());
  guardDemoFile(DEMO_DB);
  const env = {
    ...process.env,
    MINDALLY_DB: DEMO_DB,
    MINDALLY_DEMO: '1',
    MINDALLY_AI: '0', // the demo never needs an API key or a model provider
    ROUND_SECONDS: process.env.ROUND_SECONDS ?? DEFAULT_ROUND_SECONDS,
  };
  console.log(`Demo: ${DEMO_DB}, AI off, ${env.ROUND_SECONDS}-second rounds.`);
  const child = spawn('npm', ['run', 'dev'], { cwd: path.resolve(path.dirname(DEMO_DB), '../..'), env, stdio: 'inherit', shell: process.platform === 'win32' });
  child.on('exit', (code) => process.exit(code ?? 0));
}

function report(result: { added: number; kept: number; tokensUpdated: number }) {
  console.log(`Demo database: ${DEMO_DB}`);
  console.log(`  ${result.added} users added, ${result.kept} already there (progress untouched), ${result.tokensUpdated} sign-in tokens re-issued.`);
  console.log(`  Sign-in tokens: ${DEMO_CREDENTIALS} (local only; Git ignores server/data/).`);
}

const [command, ...args] = process.argv.slice(2);
try {
  switch (command) {
    case 'seed':
      report(seed());
      break;
    case 'reset':
      report(reset(args.includes('--new-tokens')));
      break;
    case 'links': {
      const numbers = args.filter((a) => /^\d+$/.test(a)).map(Number);
      const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173';
      links(numbers.length ? numbers : [1, 2], base.replace(/\/$/, ''));
      break;
    }
    case 'start':
      start();
      break;
    default:
      console.log('Usage: tsx scripts/demo.ts seed | reset [--new-tokens] | links [numbers] [base url] | start');
      process.exitCode = 1;
  }
} catch (err) {
  if (!(err instanceof DemoRefusal)) throw err;
  console.error(err.message);
  process.exitCode = 1;
}
