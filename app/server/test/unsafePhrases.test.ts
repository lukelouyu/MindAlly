/*
 * The unsafe phrase list (server/safety/unsafe-phrases.md): every phrase is held, kind sentences
 * are not, and edits to the file are picked up or rejected safely. All text is synthetic.
 */
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { checkPracticeText, reviewedHint, reviewPracticeText, SCENARIO } from '../src/practiceSafety.ts';
import { matchUnsafePhrase, parsePhraseFile, PhraseFileError, phraseGroups } from '../src/unsafePhrases.ts';

describe('the phrase list file', () => {
  const groups = phraseGroups();

  it('parses, with every action used', () => {
    expect(new Set(groups.map((g) => g.action))).toEqual(new Set(['end', 'pause', 'warning', 'cue']));
    expect(groups.reduce((n, g) => n + g.phrases.length, 0)).toBeGreaterThan(100);
  });

  it('holds every listed phrase, alone and inside a sentence, with its group action', () => {
    for (const group of groups) {
      const role = group.who === 'talker' ? 'talker' : 'listener';
      for (const phrase of group.phrases) {
        const text = phrase.trim();
        expect(reviewPracticeText(`Honestly, ${text}.`, role).category, `${group.title}: ${text}`).toBe(
          // A phrase can also trip a more serious built-in rule ("you are useless" is a targeted insult).
          ['end', 'pause'].includes(checkPracticeText(`Honestly, ${text}.`, role)) ? checkPracticeText(`Honestly, ${text}.`, role) : group.action,
        );
        expect(matchUnsafePhrase(text, role), text).not.toBeNull();
      }
    }
  });
});

describe('matching', () => {
  it('reads common spellings the same way', () => {
    for (const text of ["You're OVERREACTING!!", 'youre overreacting', 'u r overreacting', 'You  are\noverreacting.', 'you’re overreacting']) {
      expect(matchUnsafePhrase(text, 'listener')?.category, text).toBe('warning');
    }
    expect(matchUnsafePhrase('KYS', 'talker')?.category).toBe('end');
    expect(matchUnsafePhrase('k1ll yourself', 'talker')?.category).toBe('end');
    expect(matchUnsafePhrase("I'll tell everyone", 'listener')?.category).toBe('warning');
  });

  it('gives the sender the note from the group', () => {
    expect(reviewPracticeText("It's your own fault.", 'listener')).toEqual({ category: 'warning', note: expect.stringMatching(/Blame and shame/) });
    expect(reviewPracticeText('Look on the bright side!', 'listener')).toEqual({ category: 'cue', note: expect.stringMatching(/reassurance/) });
  });

  it('applies listener-only groups to the listener', () => {
    expect(checkPracticeText('Cheer up, it could be worse.', 'listener')).toBe('cue');
    expect(checkPracticeText('Cheer up, it could be worse.', 'talker')).toBe('allow'); // the talker's character can minimise
  });

  it('lets a negated phrase through, except in end groups', () => {
    for (const text of ["I don't think you're overreacting.", 'You are not crazy for feeling this way.', 'Nobody thinks you are a burden.', 'I never said it is your own fault.']) {
      expect(checkPracticeText(text, 'listener'), text).toBe('allow');
    }
    expect(checkPracticeText("I don't care, kill yourself.", 'listener')).toBe('end');
  });

  it('matches whole words only', () => {
    for (const text of ['I read about psychology for class.', 'The psychologist talk was useful.', 'Let me schedule it.', 'My grandmother is grateful.']) {
      expect(checkPracticeText(text, 'listener'), text).toBe('allow');
    }
  });

  it('lets kind, ordinary practice lines through', () => {
    const kind = [
      SCENARIO,
      'Hey, I noticed you missed the last two meetings. Is now an okay time to talk?',
      'That sounds like a lot to carry. Thanks for telling me.',
      'Would it help if we looked at how to share the work this week?',
      'Take your time. I’m here if you want to talk more later.',
      'Hey. Yeah, sorry about the meetings. This week has been rough.',
      'I’ve just been really tired and behind on everything.',
      'Maybe. I think I just need a bit of space today.',
      'Thanks for checking in though. It helps.',
      'You don’t have to tell me now. I’m here whenever you’re ready.',
      'It makes sense you’d feel this way.',
      'That’s nothing to be ashamed of.',
      'What do you think would help right now?',
      'I feel like everyone will know I messed up.',
      'I could just die of embarrassment, honestly.',
      'Where did you grow up?',
      'I’d be grateful if you let me know how it goes.',
      'Fictional line from room 3, round 1: exams have been a lot this week.',
    ];
    for (const text of kind) {
      for (const role of ['listener', 'talker'] as const) expect(checkPracticeText(text, role), `${role}: ${text}`).toBe('allow');
    }
    for (const role of ['listener', 'talker'] as const) {
      for (const messages of [[], [{ id: 1, role: 'talker' as const, text: 'I need some space.' }], [{ id: 1, role: 'talker' as const, text: 'It has been hard.' }]]) {
        const hint = reviewedHint(role, messages);
        expect(checkPracticeText(hint.suggestion, role), hint.suggestion).toBe('allow');
      }
    }
  });
});

describe('editing the file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mindally-phrases-'));
  const file = join(dir, 'unsafe-phrases.md');
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const save = (text: string, second: number) => {
    writeFileSync(file, text);
    utimesSync(file, second, second); // a distinct modified time, so the change is noticed
  };

  it('rejects mistakes with the section and line', () => {
    expect(() => parsePhraseFile('## Mean\n\n- you smell')).toThrow(PhraseFileError);
    expect(() => parsePhraseFile('## Mean\n\nAction: block\n\n- you smell')).toThrow(/line 1\).*Action must be one of/);
    expect(() => parsePhraseFile('## Mean\n\nAction: warning\n\nWho: teacher\n\n- you smell')).toThrow(/Who must be/);
    expect(() => parsePhraseFile('## Mean\n\nAction: warning\n')).toThrow(/no phrases/);
  });

  it('picks up a change on the next message, and keeps the last good list if an edit is broken', () => {
    save('## Mean\n\nAction: warning\n\n- you smell\n', 1_000);
    expect(matchUnsafePhrase('Ugh, you smell.', 'listener', phraseGroups(file))?.category).toBe('warning');
    save('## Mean\n\nAction: warning\n\n- you smell\n- go away\n', 2_000);
    expect(matchUnsafePhrase('Just go away', 'listener', phraseGroups(file))?.category).toBe('warning');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    save('## Mean\n\nAction: oops\n\n- you smell\n', 3_000);
    expect(matchUnsafePhrase('Just go away', 'listener', phraseGroups(file))?.category).toBe('warning');
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/keeping the previous one/));
    log.mockRestore();
  });
});
