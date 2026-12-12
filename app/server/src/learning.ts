import { findAccountByUserId, type Db } from './db.ts';
import { LEARNING_VERSION, assessment, lessons } from './learningContent.ts';

/**
 * Reads a learner's lesson and assessment results for the current curriculum version.
 *
 * @param pilot Pilot set; when given, the result says live practice requires passing.
 */
export function learningProgress(db: Db, userId: string, pilot?: ReadonlySet<string>) {
  const row = db.prepare('SELECT lessons, score, passed FROM learning_progress WHERE user_id = ? AND version = ?')
    .get(userId, LEARNING_VERSION) as { lessons: number; score: number | null; passed: number } | undefined;
  const account = pilot?.has(userId) ? findAccountByUserId(db, userId) : undefined;
  return {
    completed: lessons.map((_, index) => index).filter((index) => ((row?.lessons ?? 0) & (1 << index)) !== 0),
    score: row?.score ?? null,
    passed: row?.passed === 1,
    approved: pilot === undefined || Boolean(account && !account.lockedAt && !account.mustChangePassword),
  };
}

/**
 * Marks a lesson complete if the answer is correct.
 *
 * @param index Lesson number from the client, validated here.
 * @param answer Chosen option from the client, validated here.
 * @returns `true` when the answer was correct and the lesson is now complete.
 */
export function completeLesson(db: Db, userId: string, index: unknown, answer: unknown): boolean {
  if (typeof index !== 'number' || !Number.isInteger(index)) return false;
  const lesson = lessons[index];
  if (!lesson || lesson[5] !== answer) return false;
  db.prepare(`INSERT INTO learning_progress (user_id, version, lessons) VALUES (?, ?, ?)
    ON CONFLICT(user_id, version) DO UPDATE SET lessons = learning_progress.lessons | excluded.lessons`)
    .run(userId, LEARNING_VERSION, 1 << index);
  return true;
}

/**
 * Marks an assessment submission and saves the score.
 *
 * Accepted only after all lessons are done and the safety agreement is ticked.
 * A pass is never revoked by a later, lower score.
 *
 * @returns The number of correct answers, or `null` if the submission was refused.
 */
export function assessLearning(db: Db, userId: string, answers: unknown, agreed: unknown): number | null {
  if (agreed !== true || !Array.isArray(answers) || answers.length !== assessment.length ||
      !answers.every((answer, index) => Number.isInteger(answer) && answer >= 0 && answer < assessment[index][1].length)) return null;
  if (learningProgress(db, userId).completed.length !== lessons.length) return null;
  const score = assessment.filter((question, index) => answers[index] === question[2]).length;
  db.prepare(`UPDATE learning_progress SET score = ?, passed = MAX(passed, ?) WHERE user_id = ? AND version = ?`)
    .run(score, Number(score >= Math.ceil(assessment.length * 0.8)), userId, LEARNING_VERSION);
  return score;
}

/**
 * Decides whether a learner may start live practice.
 *
 * @param pilot `undefined` in demo mode, where everyone may practise.
 * @returns `null` when allowed, otherwise the message to show.
 */
export function practiceEligibility(db: Db, userId: string, pilot?: ReadonlySet<string>): string | null {
  if (pilot === undefined) return null;
  const progress = learningProgress(db, userId, pilot);
  if (!progress.passed) return 'Finish foundational learning and pass the knowledge assessment before live practice.';
  // Clearing the lessons and the assessment is enough; organiser approval is not required (11 Dec).
  return null;
}
