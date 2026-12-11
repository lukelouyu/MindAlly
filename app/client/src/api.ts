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
import type { ApiError, HomeContent, IdentityResponse, Me, StrategiesContent, SupportDirectory } from '../../server/src/protocol.ts';

// Two-learner simulator (client/duo.html): each frame opens the app with ?slot=a or ?slot=b and
// keeps its own identity under its own key, so two learners can share one browser and address.
const SLOT = new URLSearchParams(window.location.search).get('slot');
const TOKEN_KEY = SLOT && /^[a-z0-9]{1,8}$/.test(SLOT) ? `mindally.token.${SLOT}` : 'mindally.token';
const TIMEOUT_MS = 10_000;
let memoryToken: string | null = null;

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
export async function loadHomeContent(): Promise<HomeContent> {
  const content = await request<HomeContent>('/api/home');
  if (typeof content.greetings?.morning !== 'string' || typeof content.profileNote !== 'string') {
    throw new ApiFailure('The home screen text could not be read.', 200);
  }
  return content;
}
