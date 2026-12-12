/*
 * All settings come from environment variables, with safe defaults for local development.
 * See docs/ARCHITECTURE.md section 7 for the full list.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The server folder (one level up from src/). ES modules have no __dirname, so derive it.
const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.resolve(serverDir, '../.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

// `npm run dev` passes --dev. Vite forwards /api to port 8787 (client/vite.config.ts), so in
// development we always use 8787 and ignore PORT, which other dev tools often set for Vite.
// In production, hosting services tell us which port to use through PORT.
const isDev = process.argv.includes('--dev');
const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
const roundSeconds = Number(process.env.ROUND_SECONDS);
// SESSION_LIMITS=off lets developers and testers practise as often as they like. Only `npm run dev`
// and the demo honour it, so a production server can never run without the reward limits.
const limitsOffRequested = process.env.SESSION_LIMITS?.trim().toLowerCase() === 'off';

/** Server settings read once from the environment at startup. */
export const config = {
  isDev,
  port: isDev ? 8787 : Number(process.env.PORT ?? 8787),
  /** SQLite file. Relative paths are resolved from the server folder. Use ':memory:' for tests. */
  dbPath: resolveDbPath(process.env.MINDALLY_DB ?? 'data/mindally.sqlite'),
  /** Built client files, served in production (`npm run build` first). */
  clientDist: path.resolve(serverDir, '../client/dist'),
  practiceAI: process.env.MINDALLY_AI === '1' && apiKey
    ? { apiKey, model: process.env.MINDALLY_AI_MODEL?.trim() || 'claude-haiku-5-5' }
    : undefined,
  /** Demo database mode (`npm run demo:start`): lets a browser sign in with a seeded demo token from a link. */
  demo: process.env.MINDALLY_DEMO === '1',
  practiceRoundMs: Number.isFinite(roundSeconds) && roundSeconds > 0 && roundSeconds <= 600
    ? roundSeconds * 1000
    : undefined,
  /** Session limits are switched off (development or demo only; see SESSION_LIMITS above). */
  sessionLimitsOff: limitsOffRequested && (isDev || process.env.MINDALLY_DEMO === '1'),
  /** SESSION_LIMITS=off was set where it isn't allowed, so it is ignored (the server warns at startup). */
  sessionLimitsOffIgnored: limitsOffRequested && !(isDev || process.env.MINDALLY_DEMO === '1'),
  /** Moderators allowed into the moderator console. Empty: the console's API answers 404. */
  moderators: parseModeratorKeys(process.env.MODERATOR_KEYS),
  /** Staff allowed into the account tracker (admin.html), same format. Empty: its API answers 404. */
  admins: parseModeratorKeys(process.env.ADMIN_KEYS, 'ADMIN_KEYS'),
};

/** A moderator from MODERATOR_KEYS: a display name and the SHA-256 hash of their secret key. */
export interface Moderator {
  name: string;
  keyHash: string;
}

/**
 * MODERATOR_KEYS="Name:hash,Other Name:hash", where each hash is the SHA-256 (hex) of that
 * moderator's secret key. `npm run moderator:key -- "Name"` makes a key and its line.
 * Only hashes live in .env, so the file alone never lets anyone in. Bad entries are skipped
 * with a warning that never shows the value. ADMIN_KEYS (account tracker) uses the same format.
 */
export function parseModeratorKeys(value: string | undefined, variable = 'MODERATOR_KEYS'): Moderator[] {
  const moderators: Moderator[] = [];
  for (const [i, entry] of (value ?? '').split(',').entries()) {
    if (!entry.trim()) continue;
    const at = entry.lastIndexOf(':');
    const name = entry.slice(0, at).trim();
    const keyHash = entry.slice(at + 1).trim().toLowerCase();
    if (at < 0 || !name || !/^[0-9a-f]{64}$/.test(keyHash)) {
      console.warn(`${variable} entry ${i + 1} is not "Name:sha256-hex" and was skipped.`);
      continue;
    }
    moderators.push({ name, keyHash });
  }
  return moderators;
}

function resolveDbPath(value: string): string {
  return value === ':memory:' ? value : path.resolve(serverDir, value);
}
