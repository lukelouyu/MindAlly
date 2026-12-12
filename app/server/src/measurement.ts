import { findAccountByUserId, type Db } from './db.ts';
import { LEARNING_VERSION, measurementForms } from './learningContent.ts';

/** Reads a learner's optional self-checks and which one, if any, is due next. */
export function practiceMeasurement(db: Db, userId: string) {
  const row = db.prepare(`SELECT baseline AS before, follow_up AS after, round_at_baseline AS roundAtBaseline
      FROM practice_measurement WHERE user_id = ? AND version = ?`)
    .get(userId, LEARNING_VERSION) as { before: number; after: number | null; roundAtBaseline: number } | undefined;
  const phase: keyof typeof measurementForms | null = !row ? 'before' : row.after === null && completedMoreRounds(db, userId, row.roundAtBaseline) ? 'after' : null;
  return {
    before: row?.before ?? null,
    after: row?.after ?? null,
    phase,
    questions: phase ? measurementForms[phase].map(([prompt, choices]) => ({ prompt, choices })) : [],
  };
}

function completedMoreRounds(db: Db, userId: string, since: number) {
  return Boolean(db.prepare('SELECT 1 FROM completed_rounds WHERE id > ? AND (listener_id = ? OR talker_id = ?) LIMIT 1')
    .get(since, userId, userId));
}

/**
 * Saves the before- or after-practice self-check.
 *
 * @returns `true` when saved; `false` if that check is not due or the answers are invalid.
 */
export function savePracticeMeasurement(db: Db, userId: string, phase: unknown, answers: unknown): boolean {
  const available = practiceMeasurement(db, userId).phase;
  if (!available || phase !== available || !Array.isArray(answers)) return false;
  const form = measurementForms[available];
  if (answers.length !== form.length ||
      !form.every(([, choices], index) => Number.isInteger(answers[index]) && answers[index] >= 0 && answers[index] < choices.length)) return false;
  const score = form.filter(([, , correct], index) => answers[index] === correct).length;
  const result = phase === 'before'
    ? db.prepare(`INSERT OR IGNORE INTO practice_measurement (user_id, version, baseline, round_at_baseline)
        SELECT ?, ?, ?, COALESCE(MAX(id), 0) FROM completed_rounds`).run(userId, LEARNING_VERSION, score)
    : db.prepare(`UPDATE practice_measurement SET follow_up = ? WHERE user_id = ? AND version = ? AND follow_up IS NULL`)
      .run(score, userId, LEARNING_VERSION);
  return result.changes === 1;
}

/**
 * Aggregates paired self-check scores and check-ins for the pilot group.
 *
 * Groups smaller than the minimum are suppressed so no learner can be singled out.
 */
export function pilotImpact(db: Db, pilot: ReadonlySet<string> | undefined, now: number) {
  const ids = [...(pilot ?? [])].filter((id) => {
    const account = findAccountByUserId(db, id);
    return account && !account.lockedAt && !account.mustChangePassword;
  });
  if (ids.length < 10) return null;
  // One observation per approved participant, no filterable slices. Suppress the entire
  // distribution if a populated bucket is small so totals cannot reveal that bucket.
  const assessments = db.prepare('SELECT baseline, follow_up AS followUp FROM practice_measurement WHERE user_id = ? AND version = ?');
  const steps = db.prepare('SELECT outcome FROM real_world_steps WHERE user_id = ? AND due_at <= ? ORDER BY id DESC LIMIT 1');
  const pairs: { baseline: number; followUp: number }[] = [];
  const outcomes = { did_it: 0, tried: 0, no_chance: 0, skipped: 0, unanswered: 0, not_due: 0 };
  for (const id of ids) {
    const row = assessments.get(id, LEARNING_VERSION) as { baseline: number; followUp: number | null } | undefined;
    if (row && row.followUp !== null) pairs.push({ baseline: row.baseline, followUp: row.followUp });
    const latest = steps.get(id, new Date(now).toISOString()) as { outcome: 'did_it' | 'tried' | 'no_chance' | 'skipped' | null } | undefined;
    outcomes[latest ? latest.outcome ?? 'unanswered' : 'not_due']++;
  }
  const enoughPairs = pairs.length >= 5 && (pairs.length === ids.length || ids.length - pairs.length >= 5);
  const mean = (field: 'baseline' | 'followUp') => Math.round(10 * pairs.reduce((sum, pair) => sum + pair[field], 0) / pairs.length) / 10;
  return {
    participants: ids.length,
    pairedScores: enoughPairs ? { count: pairs.length, missing: ids.length - pairs.length, before: mean('baseline'), after: mean('followUp') } : null,
    outcomes: Object.values(outcomes).every((count) => count === 0 || count >= 5) ? outcomes : null,
  };
}
