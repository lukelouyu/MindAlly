/*
 * Talking to the MindAlly server.
 *
 * Every call goes through `request`, which turns any failure (no network, a timeout, a server
 * error, an unexpected answer) into an Error whose message is safe to show the learner.
 * Screens can therefore just catch and display `err.message`; nothing can crash the app.
 *
 * The device's anonymous token is kept in localStorage so the same alias and points come
 * back next time. Some browsers block storage (private mode), so every access is wrapped
 * in try/catch and we fall back to keeping the token in memory for this visit only.
 */
import type {
  AboutContent, PracticeMeasurement, LearningProgress, LearningStatus, ApiError, CheckInOutcome, HomeContent, IdentityResponse, Me, PendingStep, PendingStepResponse, RealWorldAction,
  StrategiesContent, SupportDirectory,
} from '../../server/src/protocol.ts';
import type { RegisterRequest, UpdateAccountRequest } from '../../server/src/protocol.ts';

// Two-learner simulator (client/duo.html): each frame opens the app with ?slot=a or ?slot=b and
// keeps its own identity under its own key, so two learners can share one browser and address.
const SLOT = new URLSearchParams(window.location.search).get('slot');
const TOKEN_KEY = SLOT && /^[a-z0-9]{1,8}$/.test(SLOT) ? `mindally.token.${SLOT}` : 'mindally.token';
const TIMEOUT_MS = 10_000;
let memoryToken: string | null = null;

/** Reads this device's token (per `?slot=` in the simulator), or `null` for a new device. */
export function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

function saveToken(token: string): void {
  memoryToken = token;
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage blocked: the token lives in memory until the tab closes.
  }
}

/** Forgets this device's token (after signing out). The next loadMe() starts a new guest identity. */
function forgetToken(): void {
  memoryToken = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage blocked: nothing was saved there.
  }
}

/** An Error that also carries the HTTP status, so callers can react to e.g. 401. */
class ApiFailure extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new ApiFailure('Can’t reach MindAlly right now. Check your connection and try again.', 0);
  }

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (body as ApiError | null)?.message;
    throw new ApiFailure(
      typeof message === 'string' ? message : `Something went wrong (error ${res.status}). Please try again.`,
      res.status,
    );
  }
  if (body === null || typeof body !== 'object') {
    throw new ApiFailure('MindAlly sent an answer we could not read. Please try again.', res.status);
  }
  return body as T;
}

// While a load is on its way, later callers share it. Without this, two overlapping loads on a
// first visit (React runs start-up effects twice in development) would each create a user.
let meInFlight: Promise<Me> | null = null;

/**
 * Demo sign-in link (`npm run demo:links`): http://localhost:5173/#demo=<token>.
 * The token is taken out of the address bar straight away. It is used only if the server says it
 * runs the demo database (`npm run demo:start`) and recognises the token; any token this browser
 * already had is kept under BACKUP_KEY. Otherwise the link is ignored and nothing changes.
 */
const BACKUP_KEY = `${TOKEN_KEY}.beforeDemo`;
let demoLinkToken: string | null = takeDemoLinkToken();

function takeDemoLinkToken(): string | null {
  const match = /^#demo=([A-Za-z0-9_-]{43})$/.exec(window.location.hash);
  if (!window.location.hash.startsWith('#demo=')) return null;
  history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  return match ? match[1] : null;
}

async function adoptDemoToken(token: string): Promise<Me | null> {
  try {
    const health = await request<{ demo?: boolean }>('/api/health');
    if (health.demo !== true) return null;
    const me = await request<Me>('/api/me', { headers: { Authorization: `Bearer ${token}` } });
    const previous = readToken();
    if (previous && previous !== token) {
      try {
        localStorage.setItem(BACKUP_KEY, previous);
      } catch {
        // Storage blocked: nothing to back up beyond this visit.
      }
    }
    saveToken(token);
    return me;
  } catch {
    return null; // not a demo server, or an unknown token: carry on as normal
  }
}

/** Returns this device's identity, creating one on first visit (no sign-up, no names). */
export function loadMe(): Promise<Me> {
  meInFlight ??= fetchMe().finally(() => {
    meInFlight = null; // finished (or failed): the next call, e.g. "Try again", starts fresh
  });
  return meInFlight;
}

async function fetchMe(): Promise<Me> {
  if (demoLinkToken) {
    const demoToken = demoLinkToken;
    demoLinkToken = null; // one try per link
    const me = await adoptDemoToken(demoToken);
    if (me) return me;
  }
  const token = readToken();
  if (token) {
    try {
      return await request<Me>('/api/me', { headers: { Authorization: `Bearer ${token}` } });
    } catch (err) {
      // 401: the server no longer knows this token (e.g. database reset), so start fresh below.
      if (!(err instanceof ApiFailure && err.status === 401)) throw err;
    }
  }
  const body = await request<IdentityResponse>('/api/identity', { method: 'POST' });
  if (typeof body.token !== 'string' || typeof body.me?.alias !== 'string') {
    throw new ApiFailure('MindAlly sent an answer we could not read. Please try again.', 200);
  }
  saveToken(body.token);
  return body.me;
}

/** Loads the Find Support directory. Public: needs no token. */
export async function loadSupport(): Promise<SupportDirectory> {
  const dir = await request<SupportDirectory>('/api/support');
  if (!Array.isArray(dir.services) || !Array.isArray(dir.crisis)) {
    throw new ApiFailure('The support list could not be read. Please try again.', 200);
  }
  return dir;
}

/** Home's coping strategies, from the server's database (seeded from server/seed/strategies.json). */
export async function loadStrategies(): Promise<StrategiesContent> {
  const content = await request<StrategiesContent>('/api/strategies');
  if (!Array.isArray(content.topics) || !Array.isArray(content.strategies) || typeof content.copy?.heading !== 'string') {
    throw new ApiFailure('The strategies could not be read. Please try again.', 200);
  }
  return content;
}

/** Words in Home's green header (greeting lines, profile note), from the server's database. */
export function loadAboutContent(): Promise<AboutContent> {
  return request('/api/about');
}

/** Loads the words for Home's green header. Public. */
export async function loadHomeContent(): Promise<HomeContent> {
  const content = await request<HomeContent>('/api/home');
  if (typeof content.greetings?.morning !== 'string' || typeof content.profileNote !== 'string') {
    throw new ApiFailure('The home screen text could not be read.', 200);
  }
  return content;
}

// ---------------------------------------------------------------- real-world step and 1-week check-in

/** Headers for a call that needs this device's anonymous identity. */
function authed(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${readToken() ?? ''}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  return { ...init, headers };
}

/** The learner's open real-world step, or null. `due` says whether Home should ask how it went. */
export async function loadStep(): Promise<PendingStep | null> {
  const body = await request<PendingStepResponse>('/api/action', authed());
  return body.step && typeof body.step.action === 'string' ? body.step : null;
}

/** Saves the step picked after practice. Fails with a readable message if one is already open. */
export async function chooseStep(action: RealWorldAction): Promise<PendingStep> {
  const body = await request<PendingStepResponse>('/api/action', authed({ method: 'POST', body: JSON.stringify({ action }) }));
  if (!body.step) throw new ApiFailure('MindAlly sent an answer we could not read. Please try again.', 200);
  return body.step;
}

/** Answers the 1-week check-in, which closes the step. */
export async function answerCheckIn(outcome: CheckInOutcome): Promise<void> {
  await request<{ ok: true }>('/api/action/check-in', authed({ method: 'POST', body: JSON.stringify({ outcome }) }));
}

// ---------------------------------------------------------------- optional account and settings

/** Checks that an answer looks like a Me before a screen uses it. */
function asMe(body: Me): Me {
  if (typeof body.alias !== 'string' || typeof body.points?.base !== 'number') {
    throw new ApiFailure('MindAlly sent an answer we could not read. Please try again.', 200);
  }
  return body;
}

/** Creates an account for this device's identity; points, rounds and streak stay. */
export async function registerAccount(details: RegisterRequest): Promise<Me> {
  return asMe(await request<Me>('/api/account', authed({ method: 'POST', body: JSON.stringify(details) })));
}

/**
 * Signs this device in to an account. The device switches to the account's token; the guest
 * identity it had before is left behind on the server (its progress does not move).
 */
export async function signIn(username: string, password: string): Promise<Me> {
  const body = await request<IdentityResponse>('/api/account/sign-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (typeof body.token !== 'string') throw new ApiFailure('MindAlly sent an answer we could not read. Please try again.', 200);
  saveToken(body.token);
  return asMe(body.me);
}

/** Changes the username and/or school level (only the fields given). */
export async function updateAccount(changes: UpdateAccountRequest): Promise<Me> {
  return asMe(await request<Me>('/api/account', authed({ method: 'PATCH', body: JSON.stringify(changes) })));
}

/** Changes the password. Other devices signed in to the account are signed out. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await request<{ ok: true }>('/api/account/password', authed({ method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }));
}

/** Signs this device out, then starts a fresh guest identity (no progress) so the app keeps working. */
export async function signOut(): Promise<Me> {
  await request<{ ok: true }>('/api/account/sign-out', authed({ method: 'POST', body: '{}' }));
  forgetToken();
  return loadMe();
}

/** Swaps the alias for another generated one. Practice partners see the new one from the next session. */
export async function newAlias(): Promise<Me> {
  return asMe(await request<Me>('/api/me/alias', authed({ method: 'POST', body: '{}' })));
}
/** Loads the learner's lessons, questions and progress. */
export function loadLearning(): Promise<LearningStatus> {
  return request('/api/learning', authed());
}

/**
 * Submits an answer to a lesson question.
 *
 * @param lesson Lesson number, from 0.
 * @param answer Index of the chosen option.
 * @returns Updated progress.
 */
export function saveLesson(lesson: number, answer: number): Promise<LearningProgress> {
  return request('/api/learning/lesson', authed({ method: 'POST', body: JSON.stringify({ lesson, answer }) }));
}

/**
 * Submits the knowledge check.
 *
 * @param answers Index of the chosen option for each question.
 * @param agreed Whether the learner ticked the safety agreement.
 * @returns Updated progress, including the score.
 */
export function saveAssessment(answers: number[], agreed: boolean): Promise<LearningProgress> {
  return request('/api/learning/assessment', authed({ method: 'POST', body: JSON.stringify({ answers, agreed }) }));
}
/** Loads the optional practice self-checks and which one is due. */
export function loadMeasurement(): Promise<PracticeMeasurement> {
  return request('/api/measurement', authed());
}

/** Submits the before- or after-practice self-check. */
export function saveMeasurement(phase: 'before' | 'after', answers: number[]): Promise<PracticeMeasurement> {
  return request('/api/measurement', authed({ method: 'POST', body: JSON.stringify({ phase, answers }) }));
}

interface AppealStatus {
  available: boolean;
  status: 'open' | 'reviewed' | null;
}
/** Checks whether the learner's latest conduct hold can be appealed. */
export function conductAppealStatus(): Promise<AppealStatus> {
  return request('/api/conduct-appeal', authed());
}
/** Asks a moderator to review the learner's latest conduct hold. */
export function submitConductAppeal(): Promise<AppealStatus> {
  return request('/api/conduct-appeal', authed({ method: 'POST' }));
}

interface PracticeBlockList {
  blocks: { id: string; alias: string }[];
}
/** Lists the partners this learner has blocked. */
export function loadPracticeBlocks(): Promise<PracticeBlockList> {
  return request('/api/practice-blocks', authed());
}
/** Unblocks a partner. Returns the updated list. */
export function removePracticeBlock(id: string): Promise<PracticeBlockList> {
  return request(`/api/practice-blocks/${encodeURIComponent(id)}`, authed({ method: 'DELETE' }));
}
