/*
 * The 100 fictional demo users. Generated from a fixed seed, so every rehearsal starts from
 * exactly the same aliases, points and round counts. Only the sign-in tokens are random,
 * and those stay in the local credentials file (see demo.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { applicationId, DEMO_APPLICATION_ID, type UserRow } from '../src/db.ts';
import { ADJECTIVES, ANIMALS } from '../src/identity.ts';

/** Number of fictional users in the demo database. */
export const DEMO_USER_COUNT = 100;

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The demo database. Fixed on purpose: the demo commands never touch any other file. */
export const DEMO_DB = path.join(serverDir, 'data', 'demo.sqlite');
/** The normal app database, which the demo commands refuse to touch. */
export const NORMAL_DB = path.join(serverDir, 'data', 'mindally.sqlite');
/** Demo sign-in tokens. In server/data/, which Git ignores. */
export const DEMO_CREDENTIALS = path.join(serverDir, 'data', 'demo-identities.json');

/** Small seeded pseudo-random generator (mulberry32): same seed, same numbers, every time. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "demo-user-001" for user 1. */
export const demoUserId = (n: number) => `demo-user-${String(n).padStart(3, '0')}`;

/**
 * Starting progress mix: 20 new users, then light, regular and keen users.
 * A completed practice is 2 rounds; a practice that ended early may leave an odd count.
 * Base points: 60 for every practice that started. Bonus: partners' stars x 2.
 */
function startingProgress(n: number, random: () => number): Pick<UserRow, 'pointsBase' | 'pointsBonus' | 'roundsDone'> {
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  if (n <= 20) return { pointsBase: 0, pointsBonus: 0, roundsDone: 0 }; // new: never practised
  const rounds = n <= 50 ? between(1, 4) : n <= 80 ? between(5, 12) : n <= 95 ? between(13, 30) : between(31, 60);
  const practices = Math.ceil(rounds / 2) + (random() < 0.3 ? 1 : 0); // sometimes one more that ended early
  let bonus = 0;
  for (let i = 0; i < Math.floor(rounds / 2); i++) bonus += between(2, 5) * 2;
  return { pointsBase: practices * 60, pointsBonus: bonus, roundsDone: rounds };
}

/** Builds the fixed demo users. A seeded shuffle makes the list identical on every run. */
export function demoFixtures(): UserRow[] {
  const random = seeded(20261212);
  // Every adjective-animal pair, shuffled with the seed, so the 100 aliases are all different.
  const aliases = ADJECTIVES.flatMap((adjective) => ANIMALS.map((animal) => `${adjective} ${animal}`));
  for (let i = aliases.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [aliases[i], aliases[j]] = [aliases[j], aliases[i]];
  }
  return Array.from({ length: DEMO_USER_COUNT }, (_, i) => ({
    id: demoUserId(i + 1),
    alias: aliases[i],
    ...startingProgress(i + 1, random),
  }));
}

/** What the credentials file holds: one token per demo user. */
export interface DemoCredentials {
  note: string;
  users: { number: number; id: string; alias: string; token: string }[];
}

/** A demo command refused to run; the message says why and what to do. */
export class DemoRefusal extends Error {}

/**
 * Refuses unless `file` is clearly the demo database: named demo*.sqlite, not the normal app
 * database, and (if it already exists) stamped with the demo marker that seeding writes.
 */
export function guardDemoFile(file: string, normalDb = NORMAL_DB): void {
  const resolved = path.resolve(file);
  if (!/^demo[\w-]*\.sqlite$/i.test(path.basename(resolved))) {
    throw new DemoRefusal(`Refusing: ${resolved} is not a demo database (its name must start with "demo" and end in .sqlite).`);
  }
  if (resolved.toLowerCase() === path.resolve(normalDb).toLowerCase()) {
    throw new DemoRefusal(`Refusing: ${resolved} is the normal app database.`);
  }
  if (!fs.existsSync(resolved)) return;
  const db = new DatabaseSync(resolved, { readOnly: true });
  try {
    if (applicationId(db) !== DEMO_APPLICATION_ID) {
      throw new DemoRefusal(`Refusing: ${resolved} exists but was not made by "npm run demo:seed". Move it away and try again.`);
    }
  } finally {
    db.close();
  }
}
