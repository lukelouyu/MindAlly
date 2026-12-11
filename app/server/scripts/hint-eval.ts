/*
 * Live AI Hint check: runs every synthetic case in scripts/hintCases.ts through the real server
 * hint path and prints each suggestion, where it came from, and any problems the judge finds.
 *
 *   npm run hint:eval
 *
 * It reads MINDALLY_AI and ANTHROPIC_API_KEY the same way the server does (from the environment
 * or the .env file beside the app README). The key is never printed. Without them, it shows the
 * reviewed hints the app falls back to. All conversation text is fictional.
 */
import { config } from '../src/config.ts';
import { createPracticeAI } from '../src/practiceAI.ts';
import { reviewedHint } from '../src/practiceSafety.ts';
import { ALL_HINT_CASES, caseSupport, judgeHint } from './hintCases.ts';

const keySet = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
console.log(`MINDALLY_AI=1: ${process.env.MINDALLY_AI === '1' ? 'yes' : 'no'}. ANTHROPIC_API_KEY set: ${keySet ? 'yes' : 'no'}.`);
console.log(config.practiceAI ? `Asking Claude (${config.practiceAI.model}).\n` : 'AI is off, so these are the reviewed hints.\n');

// Wrap fetch to note why a Claude answer was not used, without logging the request (it holds the key).
let why = '';
const request: typeof fetch = async (url, init) => {
  try {
    const response = await fetch(url, init);
    const copy = response.clone();
    if (!response.ok) why = `HTTP ${response.status}: ${(await copy.text()).slice(0, 200)}`;
    else {
      const body = await copy.json() as { stop_reason?: string; content?: { text?: string }[] };
      why = body.stop_reason === 'end_turn'
        ? `the answer failed MindAlly's checks (length, wording or local rules): ${body.content?.[0]?.text ?? ''}`
        : `stop_reason was ${body.stop_reason}`;
    }
    return response;
  } catch (error) {
    why = `the request failed: ${error instanceof Error ? error.name : 'unknown error'}`;
    throw error;
  }
};
// The server gives Claude 5 seconds; keep the same limit so the result matches the app.
const ai = config.practiceAI ? createPracticeAI(config.practiceAI, request) : null;

let failures = 0;
for (const testCase of ALL_HINT_CASES) {
  why = '';
  const support = caseSupport(testCase); // as the server does: Find Support entries when they ask about support
  const chosen = (await ai?.hint('listener', testCase.messages, support)) ?? reviewedHint('listener', testCase.messages, support);
  const hint = support ? { ...chosen, support: support.entries } : chosen;
  const problems = judgeHint(testCase, hint);
  failures += problems.length ? 1 : 0;
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${testCase.name}`);
  console.log(`  Partner: ${testCase.messages.at(-1)!.text}`);
  console.log(`  Source: ${hint.source === 'ai' ? 'Claude' : 'reviewed fallback'}${ai && hint.source === 'reviewed' ? ` (because ${why || 'of a timeout'})` : ''}`);
  console.log(`  Coaching: ${hint.coaching}`);
  console.log(`  Suggestion: ${hint.suggestion}`);
  if (hint.support) console.log(`  Find Support: ${hint.support.map((entry) => entry.name).join(', ')}`);
  for (const problem of problems) console.log(`  Problem: ${problem}`);
  console.log();
}
process.exitCode = failures ? 1 : 0;
