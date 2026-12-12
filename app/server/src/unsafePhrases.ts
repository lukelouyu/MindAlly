/*
 * Unsafe peer-support phrases, read from server/safety/unsafe-phrases.md so the team can edit the
 * list without touching code. See that file for the format. The file is re-read when it changes,
 * and a broken edit keeps the last good list (startup fails instead, so a bad file is noticed).
 */
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { PracticeRole, SafetyCategory } from './protocol.ts';

/** The editable Markdown list of unsafe phrases. */
export const PHRASE_FILE = fileURLToPath(new URL('../safety/unsafe-phrases.md', import.meta.url));

const ACTIONS = ['end', 'pause', 'warning', 'cue'] as const;
const WHO = ['anyone', 'listener', 'talker'] as const;
type Action = (typeof ACTIONS)[number];

/** One `##` section of the phrase file: its action, who it applies to, its note and phrases. */
export interface PhraseGroup {
  title: string;
  action: Action;
  who: (typeof WHO)[number];
  note?: string;
  /** Normalised phrases, padded with spaces for whole-word matching. */
  phrases: string[];
}

/** What a matched phrase means for a message: its action and the note the sender sees. */
export interface PhraseMatch {
  category: Action;
  note?: string;
  group: string;
  exact: boolean;
}

// Short forms people type, so "you're", "youre", "you are" and "u r" all read the same.
const EXPAND: Record<string, string> = {
  youre: 'you are', youll: 'you will', youd: 'you would', youve: 'you have', u: 'you', r: 'are',
  im: 'i am', ive: 'i have', its: 'it is', thats: 'that is', whats: 'what is', theres: 'there is',
  theyre: 'they are', dont: 'do not', doesnt: 'does not', didnt: 'did not', cant: 'can not',
  cannot: 'can not', wont: 'will not', isnt: 'is not', arent: 'are not', wasnt: 'was not',
};
// Look-alike characters inside words: "k1ll", "p$ycho", "st@y".
const LOOKALIKE: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '@': 'a', $: 's' };
const NEGATIONS = new Set(['not', 'never', 'no', 'nobody', 'noone', 'nothing', 'nor']);

/** Lowercase words separated by single spaces, padded with a space at each end. */
export function normalisePhrase(text: string): string {
  const words = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[​-‍﻿]/gu, '')
    .replace(/[‘’`´]/gu, "'")
    .replace(/\bi'll\b/g, 'i will')
    .replace(/\bi'd\b/g, 'i would')
    .replace(/'/g, '')
    .split(/\s+/)
    .map((word) => (/[a-z]/.test(word) ? word.replace(/[01345@$]/g, (c) => LOOKALIKE[c]) : word))
    .join(' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => EXPAND[word] ?? word)
    .join(' ');
  return ` ${words} `;
}

/** Thrown when the phrase file is malformed; the message names the line. */
export class PhraseFileError extends Error {}

/**
 * Parses the unsafe-phrase Markdown file into groups.
 *
 * @param markdown The file's text.
 * @returns One group per `##` section, with normalised phrases.
 * @throws PhraseFileError If a section lacks an action or has an unknown setting.
 */
export function parsePhraseFile(markdown: string): PhraseGroup[] {
  const groups: PhraseGroup[] = [];
  let current: { title: string; line: number; action?: string; who?: string; note?: string; phrases: string[] } | null = null;
  const close = () => {
    if (!current) return;
    if (current.action === undefined) {
      if (current.phrases.length && current.title !== 'How to edit this file') {
        throw new PhraseFileError(`Section "${current.title}" (line ${current.line}) has phrases but no "Action:" line.`);
      }
      return;
    }
    const action = ACTIONS.find((a) => a === current!.action);
    const who = WHO.find((w) => w === (current!.who ?? 'anyone'));
    if (!action) throw new PhraseFileError(`Section "${current.title}" (line ${current.line}): Action must be one of ${ACTIONS.join(', ')}.`);
    if (!who) throw new PhraseFileError(`Section "${current.title}" (line ${current.line}): Who must be one of ${WHO.join(', ')}.`);
    if (!current.phrases.length) throw new PhraseFileError(`Section "${current.title}" (line ${current.line}) has an Action but no phrases.`);
    groups.push({ title: current.title, action, who, note: current.note, phrases: current.phrases });
  };

  markdown.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      close();
      current = { title: heading[1].trim(), line: index + 1, phrases: [] };
      return;
    }
    if (!current) return;
    const field = /^\**(Action|Who|Note)\**\s*:\**\s*(.+)$/i.exec(line);
    if (field) {
      const value = field[2].replace(/`/g, '').trim();
      const key = field[1].toLowerCase() as 'action' | 'who' | 'note';
      current[key] = key === 'note' ? value : value.toLowerCase();
      return;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      const phrase = normalisePhrase(bullet[1].replace(/[`"“”]/g, ''));
      if (phrase.trim()) current.phrases.push(phrase);
    }
  });
  close();
  if (!groups.length) throw new PhraseFileError('No phrase groups found.');
  return groups;
}

let cache: { file: string; mtimeMs: number; groups: PhraseGroup[] } | null = null;

/** The current list, re-read when the file changes. A broken edit keeps the last good list. */
export function phraseGroups(file = PHRASE_FILE): PhraseGroup[] {
  let mtimeMs: number;
  try {
    mtimeMs = statSync(file).mtimeMs;
  } catch (err) {
    if (cache?.file === file) return cache.groups;
    throw err;
  }
  if (cache?.file === file && cache.mtimeMs === mtimeMs) return cache.groups;
  try {
    const groups = parsePhraseFile(readFileSync(file, 'utf8'));
    cache = { file, mtimeMs, groups };
    return groups;
  } catch (err) {
    if (cache?.file !== file) throw err;
    console.error(`Unsafe phrase list not reloaded, keeping the previous one: ${(err as Error).message}`);
    cache.mtimeMs = mtimeMs; // don't log again until the next edit
    return cache.groups;
  }
}

const SEVERITY: SafetyCategory[] = ['end', 'pause', 'warning', 'cue'];

/** The most serious listed phrase in `text`, or null. */
export function matchUnsafePhrase(text: string, role: PracticeRole, groups = phraseGroups()): PhraseMatch | null {
  const normal = normalisePhrase(text);
  let best: PhraseMatch | null = null;
  for (const group of groups) {
    if (group.who !== 'anyone' && group.who !== role) continue;
    if (best && SEVERITY.indexOf(best.category) <= SEVERITY.indexOf(group.action)) continue;
    const hit = group.phrases.some((phrase) => {
      for (let at = normal.indexOf(phrase); at !== -1; at = normal.indexOf(phrase, at + 1)) {
        // "I don't think you are overreacting" is kind: skip a phrase negated just before it.
        const before = normal.slice(0, at).trim().split(' ').slice(-3);
        if (group.action === 'end' || !before.some((word) => NEGATIONS.has(word))) return true;
      }
      return false;
    });
    if (hit) best = { category: group.action, note: group.note, group: group.title, exact: group.phrases.includes(normal) };
  }
  return best;
}
