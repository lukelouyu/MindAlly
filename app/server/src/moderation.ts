/*
 * Moderator access and the report retention timer. The moderator API itself is in routes.ts.
 *
 * Access: moderators are listed only on the server, in MODERATOR_KEYS (config.ts), as a name and
 * the SHA-256 hash of a long random key. The console sends the key in its own header,
 * X-Moderator-Key. Learner tokens are never looked at here: a learner's Bearer token, or a
 * learner token put in that header, matches no moderator hash, so it gets 401.
 *
 * Why a hashed shared key and not moderator accounts? It is the simplest thing that is safe for a
 * small team: the keys are 256-bit random (no guessing), .env holds only hashes, and removing a
 * line revokes one moderator. Real accounts (sign-in, 2FA, per-person audit) are the next step if
 * the moderator team grows.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Moderator } from './config.ts';
import { deleteExpiredReportTranscripts, REPORT_RETENTION, type Db, type ReportRetention } from './db.ts';

/** HTTP header that carries a moderator key. */
export const MODERATOR_HEADER = 'x-moderator-key';

/** A new moderator key and the line to put in MODERATOR_KEYS (see scripts/moderator-key.ts). */
export function newModeratorKey(name: string): { key: string; entry: string } {
  const key = randomBytes(32).toString('base64url');
  return { key, entry: `${name}:${hashKey(key)}` };
}

/** Hashes a moderator or admin key with SHA-256; only the hash is configured. */
export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

/** The moderator whose key this is, or undefined. Compares in constant time. */
export function findModerator(moderators: readonly Moderator[], key: string): Moderator | undefined {
  if (!key) return undefined;
  const given = Buffer.from(hashKey(key), 'hex'); // hashing first makes every comparison the same length
  return moderators.find((m) => timingSafeEqual(given, Buffer.from(m.keyHash, 'hex')));
}

/**
 * Runs the retention rule now (the startup sweep) and then every `intervalMs`. The timer is
 * unref'd, so it never keeps the process alive on its own. Returns a function that stops it.
 */
export function startReportRetention(
  db: Db,
  options: { retention?: ReportRetention; intervalMs?: number; now?: () => number } = {},
): () => void {
  const { retention = REPORT_RETENTION, intervalMs = 60 * 60_000, now = Date.now } = options;
  const sweep = () => {
    try {
      const deleted = deleteExpiredReportTranscripts(db, retention, now());
      if (deleted > 0) console.log(`Report retention: deleted ${deleted} transcript(s).`);
    } catch (err) {
      console.error('Report retention sweep failed:', err); // try again at the next tick
    }
  };
  sweep();
  const timer = setInterval(sweep, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
