/*
 * Find Support in the AI Hint (src/supportHints.ts): which partner messages count as asking about
 * support, and which entries of the real directory (server/seed/support.json) a hint may show.
 * Messages are synthetic.
 */
import { describe, expect, it } from 'vitest';
import { readSeedFiles } from '../src/content.ts';
import { asksAboutSupport, supportFor } from '../src/supportHints.ts';

const directory = readSeedFiles().support;
const names = (text: string) => supportFor(text, directory)?.entries.map((entry) => entry.name) ?? [];

describe('asking about support', () => {
  it.each([
    'Who can I talk to about this?',
    'I don’t know who I could talk to about it.',
    'I think I need some help.',
    'Should I see a counsellor?',
    'I’ve been thinking of getting help but I’m scared.',
    'I need someone to talk to.',
  ])('counts "%s"', (text) => expect(asksAboutSupport(text)).toBe(true));

  it.each([
    'I need help with my maths homework.',
    'Can you help me with the project slides?',
    'I’m worried about my exam.',
    'Thanks for checking on me.',
  ])('does not count "%s"', (text) => expect(asksAboutSupport(text)).toBe(false));
});

describe('choosing entries from the Find Support directory', () => {
  it('fits the service to what they said, and always adds a 24/7 line', () => {
    expect(names('Who can I talk to about this?')).toEqual(['CHAT (IMH)', 'National mindline 1771']);
    expect(names('I’m scared people will find out if I see a therapist')[0]).toBe('eC2.sg (Fei Yue)'); // online
    expect(names('I need someone to talk to, but someone my age')[0]).toMatch(/peer supporters/);
    expect(names('Should I see a counsellor at school?')[0]).toBe('Your school counsellor');
    expect(names('My boss is crushing me, I need someone to talk to')[0]).toBe('mindline at work');
  });

  it('leads with both 24/7 crisis lines when they need someone now', () => {
    const pick = supportFor('Is there anyone I can talk to tonight? I can’t cope.', directory);
    expect(pick?.urgent).toBe(true);
    expect(pick?.entries.map((entry) => entry.name)).toEqual(directory.crisis.map((line) => line.name));
  });

  it('only shows real directory entries, free and not limited to one university', () => {
    const known = new Set([...directory.crisis, ...directory.services].map((entry) => entry.name));
    for (const text of ['Who can I talk to?', 'I want to see a counsellor at uni', 'I need some help at NUS', 'Is there anyone online I can chat to? I need help']) {
      for (const entry of supportFor(text, directory)?.entries ?? []) {
        expect(known.has(entry.name)).toBe(true);
        expect(entry.name).not.toMatch(/\b(?:NUS|NTU)\b|Polyclinic/);
      }
    }
  });

  it('is null when the message is not about support', () => {
    expect(supportFor('I had my stats exam this morning', directory)).toBeNull();
    expect(supportFor(undefined, directory)).toBeNull();
  });
});
