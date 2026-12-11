/*
 * AI Hint quality on synthetic conversations (scripts/hintCases.ts): an exam worry, a request for
 * space, a direct request for advice, and a topic outside the preset scenario.
 *   - The reviewed hint (used when Claude is off or fails) answers the latest turn sensibly.
 *   - Claude is asked to respond to the partner's latest message, named apart from the history.
 *   - A Claude hint that sounds scripted, reassures too fast or asks several questions is replaced.
 * Claude is mocked here; `npm run hint:eval` runs the same cases against the real model.
 */
import { describe, expect, it, vi } from 'vitest';
import { ALL_HINT_CASES, caseSupport, HINT_CASES, judgeHint } from '../scripts/hintCases.ts';
import { createPracticeAI } from '../src/practiceAI.ts';
import { reviewedHint } from '../src/practiceSafety.ts';

const SETTINGS = { apiKey: 'test-key', model: 'test-model' };
const answer = (value: object) => Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(value) }] });
const [exam, space, advice, offScript] = HINT_CASES;

describe('reviewed hints', () => {
  it.each(ALL_HINT_CASES.map((testCase) => [testCase.name, testCase] as const))('%s', (_name, testCase) => {
    const support = caseSupport(testCase);
    const chosen = reviewedHint('listener', testCase.messages, support);
    const hint = support ? { ...chosen, support: support.entries } : chosen;
    expect(hint.source).toBe('reviewed');
    expect(judgeHint(testCase, hint), hint.suggestion).toEqual([]);
  });

  it('waits for the partner when they have not answered yet', () => {
    const hint = reviewedHint('listener', [{ id: 1, role: 'listener', text: 'Hey, is now a good time to talk?' }]);
    expect(hint.suggestion).not.toMatch(/\?/);
  });
});

describe('Claude hints', () => {
  it('names the partner’s latest message, from the same three turns, as the one to answer', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(answer({ coaching: 'Acknowledge the exam.', suggestion: 'Ugh, that exam sounds stressful.' }));
    await createPracticeAI(SETTINGS, request).hint('listener', exam.messages);
    const body = JSON.parse(String(request.mock.calls[0][1]?.body));
    const data = JSON.parse(body.messages[0].content);
    expect(Object.keys(data)).toEqual(['scenario', 'role', 'turns', 'partnerLatest']);
    expect(data.turns).toHaveLength(3);
    expect(data.partnerLatest).toBe(exam.messages.at(-1)!.text);
    expect(body.system).toMatch(/do not assume they failed/i);
    // The peer-support guides' listening skills are part of the instructions.
    for (const skill of ['reflect', 'affirm', 'normalise', 'encourage', 'empower', 'follow up']) expect(body.system).toContain(skill);
  });

  it('gives Claude the Find Support options only when the partner asks about support', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(answer({ coaching: 'Refer: name one option.', suggestion: 'CHAT (IMH) is free for people our age. Want to look at it together?' }));
    const asks = ALL_HINT_CASES.find((testCase) => testCase.referTo)!;
    const support = caseSupport(asks);
    const hint = await createPracticeAI(SETTINGS, request).hint('listener', asks.messages, support);
    const data = JSON.parse(JSON.parse(String(request.mock.calls[0][1]?.body)).messages[0].content);
    expect(data.supportOptions).toEqual(support!.entries);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body)).system).toMatch(/never name any other service, phone number, website or link/i);
    expect(hint?.source).toBe('ai');
    expect(caseSupport(exam)).toBeNull(); // an exam worry is not a request for support: nothing extra is sent
  });

  it('is null before the partner has spoken', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(answer({ coaching: 'Ask first.', suggestion: 'Is now a good time to talk?' }));
    await createPracticeAI(SETTINGS, request).hint('listener', []);
    expect(JSON.parse(JSON.parse(String(request.mock.calls[0][1]?.body)).messages[0].content).partnerLatest).toBeNull();
  });

  // Synthetic model answers: the good ones pass the case's checks, the poor ones are thrown away.
  // Each coaching tip names the listening skill it uses, as the prompt asks.
  const good = [
    [exam, 'Reflect the disappointment and the not knowing.', 'Oh no, that’s a rough morning. Waiting to find out how the exam went is the worst, no wonder you’re disappointed and scared.'],
    [space, 'Respect their request for space.', 'Of course, no pressure. I’m here whenever you feel like it.'],
    [advice, 'They asked, so offer one small idea and let them choose.', 'Maybe pick the one part of the project that’s due soonest and start there? I can help you sort out the rest.'],
    [offScript, 'Reflect what they shared about their cat.', 'Oh no, that sounds exhausting, being up all night checking on her. How’s she doing today?'],
  ] as const;
  it.each(good.map(([testCase, coaching, suggestion]) => [testCase.name, testCase, coaching, suggestion] as const))('keeps a good answer: %s', async (_name, testCase, coaching, suggestion) => {
    const ai = createPracticeAI(SETTINGS, async () => answer({ coaching, suggestion }));
    const hint = await ai.hint('listener', testCase.messages);
    expect(hint).toMatchObject({ source: 'ai', suggestion });
    expect(judgeHint(testCase, hint!)).toEqual([]);
  });

  it('flags a Claude hint whose coaching names no listening skill', () => {
    expect(judgeHint(space, { coaching: 'Say this.', suggestion: 'Of course, no pressure. I’m here whenever you feel like it.', source: 'ai' }))
      .toContain('coaching does not name a listening skill');
  });

  it('rejects quick reassurance, therapy wording and a string of questions', async () => {
    for (const suggestion of [
      'Don’t worry, I’m sure you did fine!',
      'It sounds like you’re feeling anxious about the result.',
      'What happened? Do you want to talk about it?',
      // The peer-support guides' don'ts: false hope, guilt about family, questioning their account.
      'I promise it will all work out in the end.',
      'Think about how your parents would feel if you stayed away.',
      'Are you sure that’s what happened?',
      // Repeating the learner's own last line (the exam case's listener sent this).
      'Thanks. What’s been going on?',
    ]) {
      const ai = createPracticeAI(SETTINGS, async () => answer({ coaching: 'Reassure them.', suggestion }));
      expect(await ai.hint('listener', exam.messages), suggestion).toBeNull();
    }
  });

  it('flags poor answers in the judge too, so a live run shows why', () => {
    const ai = (suggestion: string) => ({ coaching: 'x', suggestion, source: 'ai' as const });
    expect(judgeHint(exam, ai('Since you failed, maybe plan your retake?'))).not.toEqual([]);
    expect(judgeHint(exam, ai('That sounds hard. Would you like to talk about it?'))).not.toEqual([]);
    expect(judgeHint(space, ai('Okay. What’s going on, though?'))).not.toEqual([]);
    expect(judgeHint(offScript, ai('That sounds hard. Is it why you missed the meetings?'))).not.toEqual([]);
  });
});
