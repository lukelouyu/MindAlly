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
};

function resolveDbPath(value: string): string {
  return value === ':memory:' ? value : path.resolve(serverDir, value);
}
