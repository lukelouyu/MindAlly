/*
 * Day streak shown on Home: how many days in a row, ending today or yesterday, the learner
 * finished at least one practice round. Worked out from the saved round history
 * (completed_rounds), never stored, so it can't drift from what really happened.
 *
 * Days follow Singapore time (UTC+8, no daylight saving), where MindAlly is used.
 * Yesterday still counts, so a streak doesn't look broken before today's practice.
 */
const SG_OFFSET_MS = 8 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** Today's date in Singapore as YYYY-MM-DD. */
export function singaporeToday(now = Date.now()): string {
  return new Date(now + SG_OFFSET_MS).toISOString().slice(0, 10);
}

/** `days`: distinct YYYY-MM-DD dates with a completed round, newest first. */
export function streakFrom(days: readonly string[], today: string): number {
  const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
  const todayNumber = dayNumber(today);
  let expected = dayNumber(days[0] ?? '1970-01-01');
  if (todayNumber - expected > 1) return 0; // last practice was before yesterday: no streak
  let streak = 0;
  for (const day of days) {
    if (dayNumber(day) !== expected) break;
    streak += 1;
    expected -= 1;
  }
  return streak;
}
