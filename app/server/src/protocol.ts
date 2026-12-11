/*
 * Shared types: the "contract" between the server and the web client.
 *
 * Both sides import this file. It holds only types and a few plain constants, never server code,
 * so the client can import it safely.
 * If you change a shape here, TypeScript points out every place on both sides that must follow.
 */

// ---------------------------------------------------------------- identity

/** What the app knows about the person on this device. No real name, email or school. */
export interface Me {
  alias: string; // generated, e.g. "Calm Otter"
  points: { base: number; bonus: number };
  roundsDone: number; // practice rounds completed, shown on Home
  streakDays: number; // days in a row (to today or yesterday, Singapore time) with a completed round
  joinedAt: string; // ISO 8601 time this anonymous identity was created
  sessions: SessionAllowance; // practice sessions left in the rolling window (slide 15 limits)
}

/** How many practice sessions this learner has used in the rolling window, and what is still open. */
export interface SessionAllowance {
  used: number;
  limit: number;
  friendUsed: number;
  friendLimit: number;
  windowHours: number;
  /** Why a new session of each mode can't start now (shown on Pairing), or null when it can. */
  blocked: { random: string | null; friend: string | null };
}

/** Returned once, when a device first opens the app. The client keeps the token. */
export interface IdentityResponse {
  token: string;
  me: Me;
}

// ---------------------------------------------------------------- Find Support

/** Colour-coded support types (deck slide 10). */
export type SupportType = 'urgent' | 'pro' | 'peer' | 'circle' | 'self';
/** Who a service is for: secondary, JC/MI, poly/ITE, university, working adult. */
export type LearnerStatus = 'sec' | 'jc' | 'poly' | 'uni' | 'work';
/** Where it is: central, west, islandwide, or online/phone. */
export type Area = 'central' | 'west' | 'island' | 'online';
/** free, paid (or subsidised), or "ask" when the provider does not publish a cost. */
export type Cost = 'free' | 'paid' | 'ask';

export interface ContactAction {
  label: string; // "Call 1771"
  href: string; // "tel:1771"
}

/** 24/7 lines pinned at the top of Find Support, whatever the filters. */
export interface CrisisLine {
  name: string;
  detail: string;
  actions: ContactAction[];
  source: string; // official page the details were checked against
}

export interface SupportService {
  id: string;
  name: string;
  type: SupportType;
  who: string;
  cost: Cost;
  status: LearnerStatus[];
  area: Area[];
  /** null = open to everyone who fits; 'NUS' / 'NTU' = that university only; 'school' = your own school. */
  inst: 'NUS' | 'NTU' | 'school' | null;
  reach: string; // how to get help, in one sentence
  url: string; // the provider's official page (what "Share" copies)
  source: string; // where we checked the details
}

export interface SupportDirectory {
  checkedOn: string; // date every entry was last checked against its source
  crisis: CrisisLine[];
  services: SupportService[];
}

// ---------------------------------------------------------------- Home header copy

/** Words in Home's green header, served by GET /api/home. Greeting keys follow the device's clock. */
export interface HomeContent {
  greetings: { morning: string; afternoon: string; evening: string; night: string };
  profileNote: string; // shown in the profile sheet
}

// ---------------------------------------------------------------- coping strategies (Home)

/** Home's "Mindfulness & coping strategies" section, served by GET /api/strategies. */
export interface StrategiesContent {
  copy: { label: string; heading: string; helpNote: string }; // section label, heading, and the help note in each exercise
  topics: { id: string; label: string }[];
  strategies: Strategy[];
}

export interface Strategy {
  id: string;
  topic: string; // a topics[].id
  kicker: string; // small heading on the card, e.g. "Calm your body"
  title: string; // name of the exercise, shown in the detail sheet
  summary: string; // the card text; the card shows at most 2 lines of it
  minutes: number;
  icon: string; // an icon name from client/src/icons.tsx; unknown names fall back to a leaf
  tint: string; // card colour: mint, peach, lemon or sky
  intro: string;
  steps: string[];
}

/** Shape of every error the API returns, so the client can show `message` to the learner. */
export interface ApiError {
  error: string; // machine-readable code, e.g. "unauthorised"
  message: string; // plain-English text that is safe to show
}

export type PracticeRole = 'listener' | 'talker';
/** Random Mode pairs two strangers with the same round length; Friend Mode uses a room code. */
export type PracticeMode = 'random' | 'friend';

/** Learners pick any whole number of minutes per round in this range. */
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 10;
/** What the learner picks on the Pairing screen. `role` is their role in round 1. */
export interface PracticeSetup {
  mode: PracticeMode;
  minutes: number; // a whole number from MIN_MINUTES to MAX_MINUTES
  role: PracticeRole;
  agreed: boolean; // ticked both boxes on the safety check
}
export type ReportReason = 'unsafe' | 'personal' | 'not_roleplay' | 'other';
export type PracticePhase = 'waiting' | 'preview' | 'chat' | 'swap' | 'paused' | 'ended';
/** `error`: the server could not save a finished round, so it ended the practice rather than guess. */
export type PracticeEnd = 'completed' | 'declined' | 'disconnected' | 'expired' | 'safety' | 'partner_safety' | 'error';
/** `language`: swearing, held with a gentle note (local rule only; not a warning). */
export type SafetyCategory = 'allow' | 'personal_info' | 'cue' | 'warning' | 'pause' | 'end' | 'language';

export interface PracticeMessage {
  id: number;
  role: PracticeRole;
  text: string;
}

export interface PracticeState {
  code: string; // room code; only shown in Friend Mode
  mode: PracticeMode;
  minutes: number;
  phase: PracticePhase;
  round: 1 | 2;
  role: PracticeRole;
  scenario: string;
  partner: string | null;
  ready: boolean;
  warning: boolean;
  timer: { remainingMs: number; totalMs: number; running: boolean };
  messages: PracticeMessage[];
  endReason: PracticeEnd | null;
}

export interface PracticeHint {
  coaching: string;
  suggestion: string;
  source: 'ai' | 'reviewed';
}

export type PracticeResult<T = undefined> = { ok: true; value: T } | { ok: false; message: string };
type Reply<T = undefined> = (result: PracticeResult<T>) => void;

export interface PracticeClientEvents {
  /** Friend Mode: open a room and get a code to share. */
  'practice:create': (setup: PracticeSetup, reply: Reply) => void;
  /** Random Mode: wait for another learner who picked the same round length. */
  'practice:find': (setup: PracticeSetup, reply: Reply) => void;
  'practice:join': (code: string, agreed: boolean, reply: Reply) => void;
  /** Leave the queue or an unjoined room, before the practice starts. */
  'practice:cancel': (reply: Reply) => void;
  'practice:ready': (reply: Reply) => void;
  'practice:send': (text: string, reply: Reply<{ cue?: string }>) => void;
  'practice:hint': (reply: Reply<PracticeHint>) => void;
  'practice:acknowledge': (reply: Reply) => void;
  'practice:decline': () => void;
  /** Debrief, after a completed practice: 0–5 stars for how supported you felt. Adds stars × 2 to the partner's bonus. */
  'practice:rate': (stars: number, reply: Reply) => void;
  /** Sends a report to a human moderator, with the last 20 messages of the current practice if there is one. */
  'practice:report': (reason: ReportReason, reply: Reply) => void;
}

export interface PracticeServerEvents {
  'practice:state': (state: PracticeState) => void;
  'practice:settings': (settings: { ai: boolean }) => void;
}
