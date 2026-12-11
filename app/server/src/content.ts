/*
 * App content: About, Home's header lines and coping strategies, and the Find Support directory.
 *
 * The words live in JSON files in server/seed (easy for a counsellor or the wellness office to
 * edit, no code involved). `npm run content:seed` checks them and writes them into SQLite, and
 * the API serves them from there. A brand-new database is seeded automatically on start, so a
 * fresh checkout and the tests work without an extra step.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasContent, readAbout, replaceContent, seedMissingAbout, type Db } from './db.ts';
import type { AboutContent, HomeContent, StrategiesContent, SupportDirectory } from './protocol.ts';

const SEED_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed');

function readSeedFile(dir: string, name: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  } catch (err) {
    throw new Error(`${name}: ${(err as Error).message}`);
  }
}

/** Reads and checks the seed files. Throws a message naming the file and the problem. */
export function readSeedFiles(dir = SEED_DIR) {
  const about = readAboutSeed(dir);
  const home = readSeedFile(dir, 'home.json') as HomeContent;
  const strategies = readSeedFile(dir, 'strategies.json') as StrategiesContent;
  const support = readSeedFile(dir, 'support.json') as SupportDirectory;
  checkHome(home);
  checkStrategies(strategies);
  checkSupport(support);
  return { about, home, strategies, support };
}

/** Writes the seed files into the database, replacing what was there. Returns what was written. */
export function seedContent(db: Db, dir = SEED_DIR) {
  const content = readSeedFiles(dir);
  replaceContent(db, content);
  return {
    topics: content.strategies.topics.length,
    strategies: content.strategies.strategies.length,
    crisisLines: content.support.crisis.length,
    services: content.support.services.length,
  };
}

/** Seeds empty content tables and adds About to older databases without overwriting content. */
export function ensureContent(db: Db): void {
  if (!hasContent(db)) seedContent(db);
  else if (!readAbout(db)) seedMissingAbout(db, readAboutSeed(SEED_DIR));
}

// ---------------------------------------------------------------- checks

const isText = (value: unknown) => typeof value === 'string' && value.trim().length > 0;

function need(ok: boolean, where: string, problem: string): void {
  if (!ok) throw new Error(`${where}: ${problem}`);
}

function readAboutSeed(dir: string): AboutContent {
  const file = 'about.json';
  const data = readSeedFile(dir, file) as AboutContent;
  for (const key of ['title', 'heading', 'intro', 'stepsHeading', 'learnLabel', 'soloLabel'] as const) {
    need(isText(data?.[key]), file, `needs ${key}`);
  }
  need(Array.isArray(data.steps) && data.steps.length > 0, file, 'steps must be a non-empty list');
  data.steps.forEach((step, index) => {
    need(isText(step?.title) && isText(step?.description), `${file} steps[${index}]`, 'needs title and description');
  });
  need(isText(data.support?.heading) && isText(data.support?.description) && isText(data.support?.label), file, 'support needs heading, description and label');
  return data;
}

function unique(ids: string[], where: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    need(!seen.has(id), where, `the id "${id}" is used twice`);
    seen.add(id);
  }
}

function checkHome(data: HomeContent): void {
  const file = 'home.json';
  for (const part of ['morning', 'afternoon', 'evening', 'night'] as const) {
    need(isText(data?.greetings?.[part]), file, `greetings needs ${part}`);
  }
  need(isText(data.profileNote), file, 'needs profileNote');
}

function checkStrategies(data: StrategiesContent): void {
  const file = 'strategies.json';
  need(isText(data?.copy?.label) && isText(data.copy.heading) && isText(data.copy.helpNote), file, 'copy needs label, heading and helpNote');
  need(Array.isArray(data.topics) && data.topics.length > 0, file, 'topics must be a non-empty list');
  need(Array.isArray(data.strategies), file, 'strategies must be a list');
  data.topics.forEach((t, i) => need(isText(t.id) && isText(t.label), `${file} topics[${i}]`, 'needs id and label'));
  unique(data.topics.map((t) => t.id), `${file} topics`);
  const topicIds = new Set(data.topics.map((t) => t.id));
  data.strategies.forEach((s, i) => {
    const where = `${file} strategies[${i}] (${s?.id ?? 'no id'})`;
    for (const key of ['id', 'kicker', 'title', 'summary', 'icon', 'tint', 'intro'] as const) need(isText(s[key]), where, `needs ${key}`);
    need(topicIds.has(s.topic), where, `topic "${s.topic}" is not in topics`);
    need(Number.isInteger(s.minutes) && s.minutes > 0 && s.minutes <= 60, where, 'minutes must be a whole number from 1 to 60');
    need(Array.isArray(s.steps) && s.steps.length > 0 && s.steps.every(isText), where, 'steps must be a non-empty list of text');
  });
  unique(data.strategies.map((s) => s.id), `${file} strategies`);
  for (const topic of topicIds) {
    need(data.strategies.some((s) => s.topic === topic), file, `topic "${topic}" has no strategies`);
  }
}

function checkSupport(data: SupportDirectory): void {
  const file = 'support.json';
  need(/^\d{4}-\d\d-\d\d$/.test(data?.checkedOn ?? ''), file, 'checkedOn must be a date like 2026-12-10');
  need(Array.isArray(data.crisis) && data.crisis.length > 0, file, 'crisis must be a non-empty list (urgent help must always show)');
  data.crisis.forEach((c, i) => {
    const where = `${file} crisis[${i}]`;
    need(isText(c.name) && isText(c.detail) && isText(c.source), where, 'needs name, detail and source');
    need(Array.isArray(c.actions) && c.actions.length > 0 && c.actions.every((a) => isText(a.label) && isText(a.href)), where, 'needs actions with label and href');
  });
  need(Array.isArray(data.services), file, 'services must be a list');
  data.services.forEach((s, i) => {
    const where = `${file} services[${i}] (${s?.id ?? 'no id'})`;
    for (const key of ['id', 'name', 'type', 'who', 'cost', 'reach', 'url', 'source'] as const) need(isText(s[key]), where, `needs ${key}`);
    need(Array.isArray(s.status) && Array.isArray(s.area), where, 'status and area must be lists');
  });
  unique(data.services.map((s) => s.id), `${file} services`);
}
