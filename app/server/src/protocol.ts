/*
 * Shared types: the "contract" between the server and the web client.
 *
 * Both sides import this file. It holds only types and a few plain constants, never server code,
 * so the client can import it safely.
 * If you change a shape here, TypeScript points out every place on both sides that must follow.
 */

// ---------------------------------------------------------------- identity

/**
 * What the app knows about the person on this device. Never a real name, email or school name:
 * at most a made-up username and a school level, and only if they created an account.
 */
export interface Me {
  alias: string; // generated, e.g. "Calm Otter"; the only name a practice partner ever sees
  points: { base: number; bonus: number };
  roundsDone: number; // practice rounds completed, shown on Home
  streakDays: number; // days in a row (to today or yesterday, Singapore time) with a completed round
  joinedAt: string; // ISO 8601 time this anonymous identity was created
  sessions: SessionAllowance; // practice sessions left in the rolling window (slide 15 limits)
  account: AccountInfo | null; // null: practising anonymously (no account yet)
}

// ---------------------------------------------------------------- optional account (server/src/account.ts)

/** School levels, the same ids as Find Support's "I am a…" filter (client/src/supportFilters.ts). */
export const SCHOOL_LEVELS = ['sec', 'jc', 'poly', 'uni', 'work'] as const;
/** One of SCHOOL_LEVELS. */
export type SchoolLevel = (typeof SCHOOL_LEVELS)[number];

/** 3–20 letters, digits or _, starting with a letter. Made up by the learner, not their real name. */
export const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
/** Shortest password allowed. */
export const PASSWORD_MIN = 8;
/** Longest password allowed; bounds the cost of hashing. */
export const PASSWORD_MAX = 128;

/** What a learner sees about their own account. */
export interface AccountInfo {
  username: string;
  schoolLevel: SchoolLevel | null; // null: prefer not to say
  createdAt: string; // ISO 8601
  mustChangePassword: boolean; // signed in with a temporary password from an admin: Settings asks for a new one
}

// ---------------------------------------------------------------- account tracker for admins (admin.html)

/** One account as the tracker shows it. Never a password hash or a device token. */
export interface AdminAccount {
  userId: string;
  username: string;
  alias: string;
  schoolLevel: SchoolLevel | null;
  createdAt: string;
  lastSignInAt: string | null;
  lockedAt: string | null;
  mustChangePassword: boolean;
  otherDevices: number; // devices signed in with the password (the one that made the identity not counted)
  roundsDone: number;
  points: number;
}

/** Kinds of admin change recorded in the audit log. */
export const ACCOUNT_AUDIT_ACTIONS = ['edit', 'temp_password', 'lock', 'unlock', 'delete'] as const;
/** One of ACCOUNT_AUDIT_ACTIONS. */
export type AccountAuditAction = (typeof ACCOUNT_AUDIT_ACTIONS)[number];

/** A line of the tracker's audit log: who changed what, when. Never a password or an old username. */
export interface AccountAuditEntry {
  id: number;
  at: string;
  admin: string;
  action: AccountAuditAction;
  fields: string | null; // for 'edit': which fields changed, e.g. "username, school level"
  alias: string;
  username: string | null; // null once the account has been deleted
}

/** POST /api/admin/accounts/:id/temporary-password: shown to the admin once, never stored in plain text. */
export interface TemporaryPasswordResponse {
  temporaryPassword: string;
  account: AdminAccount;
}

/** POST /api/account (create, for this device's identity) */
export interface RegisterRequest {
  username: string;
  password: string;
  schoolLevel?: SchoolLevel | null;
}

/** PATCH /api/account: only the fields that change. */
export interface UpdateAccountRequest {
  username?: string;
  schoolLevel?: SchoolLevel | null;
}

/** How many practice sessions this learner has used in the rolling window, and what is still open. */
export interface SessionAllowance {
  used: number;
  limit: number;
  friendUsed: number;
  friendLimit: number;
  windowHours: number;
  /** When the oldest counted session leaves the rolling window and frees a slot; null when none is used. */
  resetsAt: string | null;
  /** The same for Friend Mode: when the oldest Friend Mode session frees its slot. */
  friendResetsAt: string | null;
  /** True on a development server started with SESSION_LIMITS=off: nothing is limited. */
  limitsOff: boolean;
  /** Why a new session of each mode can't start now (shown on Pairing), or null when it can. */
  blocked: { random: string | null; friend: string | null };
}

// ---------------------------------------------------------------- real-world step and 1-week check-in

/*
 * After practice the learner may pick one small, voluntary step to try in real life (pitch slide 10).
 * Only these fixed ids are stored, never free text, names or chat content. The words shown for
 * each id live in the client (screens/practice/RealWorldStep.tsx).
 */
export const REAL_WORLD_ACTIONS = ['check_in', 'invite', 'share_support'] as const;
/** One of REAL_WORLD_ACTIONS. */
export type RealWorldAction = (typeof REAL_WORLD_ACTIONS)[number];

/** Answers to the check-in. `skipped` closes the step without saying what happened. */
export const CHECK_IN_OUTCOMES = ['did_it', 'tried', 'no_chance', 'skipped'] as const;
/** One of CHECK_IN_OUTCOMES. */
export type CheckInOutcome = (typeof CHECK_IN_OUTCOMES)[number];

/** Days between choosing a step and Home asking how it went. */
export const CHECK_IN_AFTER_DAYS = 7;

/** GET /api/action: the learner's open step, if any. */
export interface PendingStep {
  action: RealWorldAction;
  chosenAt: string; // ISO 8601, UTC
  dueAt: string; // when the check-in opens: chosenAt + CHECK_IN_AFTER_DAYS
  due: boolean; // true once dueAt has passed by the server's clock: Home shows the check-in
}
/** Answer of GET /api/action: the open step, or `null`. */
export interface PendingStepResponse {
  step: PendingStep | null;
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

/** One way to contact a service, such as a phone call or website. */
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

/** One professional service in Find Support. */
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

/** Everything Find Support shows. */
export interface SupportDirectory {
  checkedOn: string; // date every entry was last checked against its source
  crisis: CrisisLine[];
  services: SupportService[];
}

// ---------------------------------------------------------------- Home header copy

/** Words in Home's green header, served by GET /api/home. Greeting keys follow the device's clock. */
export interface AboutContent {
  title: string;
  heading: string;
  intro: string;
  stepsHeading: string;
  steps: { title: string; description: string }[];
  learnLabel: string;
  soloLabel: string;
  support: { heading: string; description: string; label: string };
}

/** Words for Home's green header and profile sheet. */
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

/** One coping-strategy card. */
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

// ---------------------------------------------------------------- moderation (moderator console)

/**
 * What a moderator decided about a report. A fixed list, so outcomes can be counted and no
 * free text (which could hold personal details) is stored. The outcome is a record of the
 * decision: the app does not yet act on it by itself (for example, it has no ban).
 */
export const REPORT_OUTCOMES = ['no_action', 'warned', 'escalated', 'duplicate'] as const;
/** One of REPORT_OUTCOMES. */
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

/** One report in the moderator's list of open reports. No chat text here. */
export interface ReportSummary {
  id: number;
  createdAt: string; // ISO 8601, UTC
  reason: ReportReason;
  reporter: string; // alias
  reported: string | null; // alias; null when the report was sent outside a practice
  messageCount: number;
}

/** One report opened in the moderator console, with its transcript. */
export interface ReportDetail extends ReportSummary {
  originalHoldId?: number;
  status: 'open' | 'reviewed';
  outcome: ReportOutcome | null;
  reviewedAt: string | null;
  reviewer: string | null; // the moderator's name from MODERATOR_KEYS
  /** The saved messages, or null once the retention rule has deleted them. */
  transcript: PracticeMessage[] | null;
  transcriptDeletesAt: string | null; // when the retention rule will delete the transcript
}

/** Listener supports; Talker plays someone who is struggling. */
export type PracticeRole = 'listener' | 'talker';
/** Random Mode pairs two strangers with the same round length; Friend Mode uses a room code. */
export type PracticeMode = 'random' | 'friend';

/** Learners pick any whole number of minutes per round in this range. */
export const MIN_MINUTES = 5;
/** Longest round a learner can choose, in minutes. */
export const MAX_MINUTES = 10;
/** Base points each learner earns once, when Round 1 of a practice starts. Kept after Decline. */
export const BASE_POINTS = 60;
/** How long a severe-conduct end blocks the sender from starting live practice. */
export const CONDUCT_HOLD_MS = 60 * 60_000;
/** What the learner picks on the Pairing screen. `role` is their role in round 1. */
export interface PracticeSetup {
  mode: PracticeMode;
  minutes: number; // a whole number from MIN_MINUTES to MAX_MINUTES
  role: PracticeRole;
  agreed: boolean; // ticked both boxes on the safety check
}
/** Why a report exists: a learner's choice, or an automatic conduct record or appeal. */
export type ReportReason = 'unsafe' | 'personal' | 'not_roleplay' | 'other' | 'automated_abuse' | 'conduct_appeal';
/** Where a practice room is in the session state machine. */
export type PracticePhase = 'waiting' | 'preview' | 'chat' | 'swap' | 'paused' | 'ended';
/** `error`: the server could not save a finished round, so it ended the practice rather than guess. */
export type PracticeEnd = 'completed' | 'declined' | 'disconnected' | 'expired' | 'safety' | 'partner_safety' | 'conduct' | 'error';
/** `language`: swearing, held with a gentle note (local rule only; not a warning). */
export type SafetyCategory = 'allow' | 'personal_info' | 'cue' | 'warning' | 'pause' | 'end' | 'language';

/** One chat message, as both learners see it. */
export interface PracticeMessage {
  id: number;
  role: PracticeRole;
  text: string;
}

/** Everything a client needs to draw the practice; the server sends it after every change. */
export interface PracticeState {
  code: string; // room code; only shown in Friend Mode
  mode: PracticeMode;
  minutes: number;
  phase: PracticePhase;
  round: 1 | 2;
  role: PracticeRole;
  scenario: string;
  scenarioTitle?: string;
  scenarioRoleTip?: string;
  partner: string | null;
  ready: boolean;
  warning: boolean;
  timer: { remainingMs: number; totalMs: number; running: boolean };
  messages: PracticeMessage[];
  endReason: PracticeEnd | null;
  privateSupport?: boolean;
}

/** An AI Hint: one coaching tip and one editable reply, shown only to the requester. */
export interface PracticeHint {
  coaching: string;
  suggestion: string;
  source: 'ai' | 'reviewed';
  /** Entries from the Find Support directory, when the partner asked about support (listener hints only). */
  support?: HintSupport[];
}

/** One Find Support entry shown under a hint: a 24/7 crisis line or a service from the directory. */
export interface HintSupport {
  name: string;
  detail: string; // one line: who it is for and how to reach it
}

/** Acknowledgement for a practice event: a value, or a message to show. */
export type PracticeResult<T = undefined> = { ok: true; value: T } | { ok: false; message: string };
type Reply<T = undefined> = (result: PracticeResult<T>) => void;

/** Socket.IO events a client sends to the server. */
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
  'practice:block-partner': (reply: Reply) => void;
  'practice:report': (reason: ReportReason, reply: Reply) => void;
}

/** Socket.IO events the server sends to a client. */
export interface PracticeServerEvents {
  'practice:state': (state: PracticeState) => void;
  'practice:settings': (settings: { ai: boolean }) => void;
}
/** A learner's lesson and assessment results. */
export interface LearningProgress {
  completed: number[];
  score: number | null;
  passed: boolean;
  approved: boolean;
}

/** Answer of GET /api/learning: progress plus the lessons and questions (no answer key). */
export interface LearningStatus extends LearningProgress {
  pilotRequired: boolean;
  lessons: { title: string; explanation: string; example: string; prompt: string; choices: string[] }[];
  assessment: { prompt: string; choices: string[] }[];
  safetyAgreement: string[];
}
/** Optional before- and after-practice self-checks. */
export interface PracticeMeasurement {
  before: number | null;
  after: number | null;
  phase: 'before' | 'after' | null;
  questions: { prompt: string; choices: string[] }[];
}

/** Aggregate pilot figures for the admin tracker; small groups are suppressed. */
export interface PilotImpact {
  participants: number;
  pairedScores: { count: number; missing: number; before: number; after: number } | null;
  outcomes: { did_it: number; tried: number; no_chance: number; skipped: number; unanswered: number; not_due: number } | null;
}
