/** The default scenario, also used by the AI tests. */
export const GROUP_PROJECT_SCENARIO = 'A usually upbeat groupmate has missed two project meetings. Ari wants to check in privately. The groupmate can talk or ask for space.';

const scenarios = [
  {
    title: 'Missed project meetings',
    context: GROUP_PROJECT_SCENARIO,
    listener: 'Ask permission to check in. Leave room for your groupmate to say they would rather talk later.',
    talker: 'Decide whether you would like to talk or have a little space.',
    opening: 'Hey, I noticed you missed the last two meetings. Is now a good time to talk?',
    start: 'Hey Ari. I know I missed the meetings. It’s been a hard week.',
  },
  {
    title: 'Waiting for exam results',
    context: 'A classmate is worried about an exam result and wants to talk privately. The result is still unknown.',
    listener: 'Acknowledge the uncertainty. Ask what would help without guessing the result.',
    talker: 'Share only the fictional student’s worry about waiting for the result.',
    opening: 'Waiting to find out sounds stressful. Would you like to talk about it?',
    start: 'I keep thinking about the exam. Waiting for the result is hard.',
  },
  {
    title: 'Feeling left out',
    context: 'A groupmate felt left out when the others made plans for a meal. They would like someone to listen.',
    listener: 'Reflect how it felt. Avoid guessing why the group made those plans.',
    talker: 'Describe how the groupmate felt. You can ask to pause the conversation.',
    opening: 'That sounds hurtful. Would you like to tell me how it felt?',
    start: 'I found out about the meal afterwards, and I felt left out.',
  },
] as const;

/** One fictional live-practice scenario. */
export type LiveScenario = (typeof scenarios)[number];

/**
 * Picks the scenario for a practice, rotating every two completed rounds.
 *
 * @param completedRounds The host learner's completed rounds so far.
 */
export function liveScenario(completedRounds: number): LiveScenario {
  return scenarios[Math.floor(completedRounds / 2) % scenarios.length] ?? scenarios[0];
}
