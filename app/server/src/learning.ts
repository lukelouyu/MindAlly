import { findAccountByUserId, type Db } from './db.ts';
import { LEARNING_VERSION, assessment, lessons } from './learningContent.ts';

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

export function completeLesson(db: Db, userId: string, index: unknown, answer: unknown): boolean {
  if (typeof index !== 'number' || !Number.isInteger(index)) return false;
  const lesson = lessons[index];
  if (!lesson || lesson[5] !== answer) return false;
  db.prepare(`INSERT INTO learning_progress (user_id, version, lessons) VALUES (?, ?, ?)
    ON CONFLICT(user_id, version) DO UPDATE SET lessons = learning_progress.lessons | excluded.lessons`)
    .run(userId, LEARNING_VERSION, 1 << index);
  return true;
}

export function assessLearning(db: Db, userId: string, answers: unknown, agreed: unknown): number | null {
  if (agreed !== true || !Array.isArray(answers) || answers.length !== assessment.length ||
      !answers.every((answer, index) => Number.isInteger(answer) && answer >= 0 && answer < assessment[index][1].length)) return null;
  if (learningProgress(db, userId).completed.length !== lessons.length) return null;
  const score = assessment.filter((question, index) => answers[index] === question[2]).length;
  db.prepare(`UPDATE learning_progress SET score = ?, passed = MAX(passed, ?) WHERE user_id = ? AND version = ?`)
    .run(score, Number(score >= Math.ceil(assessment.length * 0.8)), userId, LEARNING_VERSION);
  return score;
}

export function practiceEligibility(db: Db, userId: string, pilot?: ReadonlySet<string>): string | null {
  if (pilot === undefined) return null;
  const progress = learningProgress(db, userId, pilot);
  if (!progress.passed) return 'Finish foundational learning and pass the knowledge assessment before live practice.';
  if (!progress.approved) return 'Live practice is limited to participants approved by the pilot organiser.';
  return null;
}
