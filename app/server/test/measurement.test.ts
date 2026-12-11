import { expect, it } from 'vitest';
import { chooseStep, insertAccount, openDb, recordCompletedRound } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { measurementForms } from '../src/learningContent.ts';
import { pilotImpact, practiceMeasurement, savePracticeMeasurement } from '../src/measurement.ts';

const before = measurementForms.before.map(([, , answer]) => answer);
const after = measurementForms.after.map(([, , answer]) => answer);

it('records each phase once and requires a new completed round for the same learner', () => {
  using db = openDb(':memory:');
  const a = createIdentity(db).user.id;
  const b = createIdentity(db).user.id;
  const c = createIdentity(db).user.id;
  recordCompletedRound(db, { sessionId: 'old', round: 1, listenerId: a, talkerId: b });
  expect(practiceMeasurement(db, a).phase).toBe('before');
  expect(savePracticeMeasurement(db, a, 'before', [0])).toBe(false);
  expect(savePracticeMeasurement(db, a, 'before', before)).toBe(true);
  expect(savePracticeMeasurement(db, a, 'before', before)).toBe(false);
  expect(savePracticeMeasurement(db, a, 'after', after)).toBe(false);
  recordCompletedRound(db, { sessionId: 'unrelated', round: 1, listenerId: b, talkerId: c });
  expect(practiceMeasurement(db, a).phase).toBe(null);
  recordCompletedRound(db, { sessionId: 'new', round: 1, listenerId: a, talkerId: b });
  expect(practiceMeasurement(db, a).phase).toBe('after');
  expect(savePracticeMeasurement(db, a, 'after', after)).toBe(true);
  expect(savePracticeMeasurement(db, a, 'after', after)).toBe(false);
  expect(practiceMeasurement(db, a)).toEqual({ before: 6, after: 6, phase: null, questions: [] });
});

it('suppresses small outcome groups and publishes only whole-pilot totals', () => {
  using db = openDb(':memory:');
  const ids = Array.from({ length: 10 }, (_, i) => {
    const id = createIdentity(db).user.id;
    insertAccount(db, { userId: id, username: `pilot-${i}`, passwordHash: 'test', schoolLevel: null });
    return id;
  });
  const cohort = new Set(ids);
  const now = Date.now();
  const past = now - 8 * 24 * 60 * 60_000;
  const choice = (id: string) => chooseStep(db, id, 'check_in', past);
  expect(pilotImpact(db, new Set(ids.slice(1)), now)).toBeNull();
  choice(ids[0]);
  expect(pilotImpact(db, cohort, now)).toEqual({ participants: 10, pairedScores: null, outcomes: null });
  for (const id of ids.slice(1, 5)) choice(id);
  expect(pilotImpact(db, cohort, now)?.outcomes).toEqual({
    did_it: 0, tried: 0, no_chance: 0, skipped: 0, unanswered: 5, not_due: 5,
  });
});
