/*
 * Anonymous identity: no sign-up, no names (PRD section 7, test plan Q01).
 *
 * The first time a device opens MindAlly, it gets:
 *   - a random secret token, kept in the browser, which proves "this is the same device"
 *   - a friendly generated alias, so a practice partner has something to call you
 *
 * The server stores only a SHA-256 hash of the token. If the database ever leaked,
 * the hashes could not be used to act as anyone.
 */
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { findUserByTokenHash, insertUser, type Db, type UserRow } from './db.ts';

// Calm, neutral words. Avoid anything that could read as a label about mental health.
export const ADJECTIVES = [
  'Calm', 'Kind', 'Bright', 'Gentle', 'Steady', 'Warm', 'Brave', 'Quiet',
  'Sunny', 'Clever', 'Patient', 'Cheerful', 'Curious', 'Friendly', 'Thoughtful', 'Easy',
];
export const ANIMALS = [
  'Otter', 'Panda', 'Heron', 'Koala', 'Dolphin', 'Robin', 'Fox', 'Turtle',
  'Owl', 'Hedgehog', 'Penguin', 'Lynx', 'Sparrow', 'Seal', 'Hare', 'Kingfisher',
];

export function generateAlias(): string {
  return `${ADJECTIVES[randomInt(ADJECTIVES.length)]} ${ANIMALS[randomInt(ANIMALS.length)]}`;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** A new device token: 256 random bits, 43 characters. Cannot be guessed. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Creates a new anonymous user and returns the one and only copy of their token. */
export function createIdentity(db: Db): { token: string; user: UserRow } {
  const token = newToken();
  const user: UserRow = { id: randomUUID(), alias: generateAlias(), pointsBase: 0, pointsBonus: 0, roundsDone: 0 };
  insertUser(db, { id: user.id, tokenHash: hashToken(token), alias: user.alias });
  return { token, user };
}

export function findUserByToken(db: Db, token: string): UserRow | undefined {
  return findUserByTokenHash(db, hashToken(token));
}
