/*
 * Optional accounts: a made-up username and a password, so a learner can keep their progress and
 * sign in on another device. Anonymous practice still works without one (identity.ts).
 *
 * What an account holds, on purpose (PDPA; many learners are under 18):
 *   - a username they make up (the sign-in name; never shown to a practice partner)
 *   - a password, stored only as a slow salted scrypt hash
 *   - optionally, their school level (the same ids as Find Support's "I am a…" filter)
 * No real name, no email, no school name. Practice chats keep showing only the generated alias.
 *
 * There is no password recovery: without an email there is nowhere to send a reset link.
 */
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import {
  PASSWORD_MAX, PASSWORD_MIN, SCHOOL_LEVELS, USERNAME_PATTERN, type SchoolLevel,
} from './protocol.ts';

// ---------------------------------------------------------------- password hashing

/*
 * scrypt is deliberately slow and memory-hungry, so guessing passwords from a leaked hash is
 * expensive. N = 2^15 takes roughly 50–100 ms per hash on a laptop: unnoticeable at sign-in,
 * costly for an attacker trying millions of guesses. Parameters are stored with each hash, so
 * they can be raised later without breaking existing accounts.
 */
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keyLength: 64, saltBytes: 16 };

function scryptAsync(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  // The async version runs on Node's thread pool, so the server keeps answering while it hashes.
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** Returns "scrypt$N$r$p$salt$hash" (salt and hash in base64url). The password itself is never kept. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT.saltBytes);
  const { N, r, p, keyLength } = SCRYPT;
  const key = await scryptAsync(password, salt, keyLength, { N, r, p, maxmem: 128 * N * r * 2 });
  return ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

/** True when `password` matches a hash made by hashPassword. Compares in constant time. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const N = Number(n), R = Number(r), P = Number(p);
  const expected = Buffer.from(hash, 'base64url');
  try {
    const key = await scryptAsync(password, Buffer.from(salt, 'base64url'), expected.length, { N, r: R, p: P, maxmem: 128 * N * R * 2 });
    return timingSafeEqual(key, expected);
  } catch {
    return false; // a damaged hash in the database: treat as "wrong password", never crash
  }
}

/**
 * A hash of a random password, used when a username is unknown: sign-in still spends the same
 * time hashing, so how long it takes doesn't reveal which usernames exist.
 */
let dummyHash: Promise<string> | null = null;
/**
 * A hash of a random password, made once.
 *
 * Sign-in checks an unknown username against it, so a missing account takes as long
 * to refuse as a wrong password and does not reveal which usernames exist.
 */
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHash;
}

// ---------------------------------------------------------------- validation

/** Why this username can't be used, or null when it is fine. */
export function usernameProblem(username: unknown): string | null {
  if (typeof username !== 'string' || !USERNAME_PATTERN.test(username)) {
    return 'Usernames are 3–20 letters, numbers or _ and start with a letter.';
  }
  return null;
}

/** Why this password can't be used, or null when it is fine. Length only: long passphrases beat symbol rules. */
export function passwordProblem(password: unknown, username?: string): string | null {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) {
    return `Use a password of at least ${PASSWORD_MIN} characters.`;
  }
  if (password.length > PASSWORD_MAX) return `Passwords can be at most ${PASSWORD_MAX} characters.`;
  if (username && password.toLowerCase().includes(username.toLowerCase())) {
    return 'Your password must not contain your username.';
  }
  return null;
}

/** A school level from the list, null for "prefer not to say", or undefined when the value is not allowed. */
export function parseSchoolLevel(value: unknown): SchoolLevel | null | undefined {
  if (value === null || value === undefined || value === '') return null;
  return typeof value === 'string' && (SCHOOL_LEVELS as readonly string[]).includes(value) ? (value as SchoolLevel) : undefined;
}

// ---------------------------------------------------------------- sign-in throttle

/*
 * Slows down password guessing: after 5 wrong passwords for one username, that username is
 * locked for 15 minutes. Kept in memory (a restart clears it), which is enough for one server.
 * Trade-off: someone could lock another learner out for 15 minutes on purpose; that is far better
 * than letting a script try thousands of passwords.
 */
export class SignInThrottle {
  private readonly failures = new Map<string, number[]>(); // username (lower case) -> times of recent failures

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 15 * 60_000,
  ) {}

  /** Milliseconds until this username may try again, or 0 when it may try now. */
  waitMs(username: string, now = Date.now()): number {
    const recent = this.recent(username, now);
    return recent.length >= this.maxFailures ? recent[0] + this.windowMs - now : 0;
  }

  fail(username: string, now = Date.now()): void {
    const key = username.toLowerCase();
    this.failures.set(key, [...this.recent(key, now), now]);
  }

  succeed(username: string): void {
    this.failures.delete(username.toLowerCase());
  }

  private recent(username: string, now: number): number[] {
    const key = username.toLowerCase();
    const recent = (this.failures.get(key) ?? []).filter((t) => t > now - this.windowMs);
    if (recent.length === 0) this.failures.delete(key); // forget old entries, so the map can't grow forever
    else this.failures.set(key, recent);
    return recent;
  }
}
