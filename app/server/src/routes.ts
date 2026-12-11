/*
 * REST API. Realtime practice (pairing, chat, timer) arrives over WebSocket in step 2;
 * everything that is a simple request and response lives here.
 *
 *   POST /api/identity   create an anonymous identity for a new device
 *   GET  /api/me         alias and points for the device's token
 *   GET  /api/support    Find Support directory (public: no token needed, test plan Q01)
 *   GET  /api/strategies Home's coping strategies (public)
 *   GET  /api/home       words in Home's green header (public)
 *
 * Content (support, strategies) is read from the database on each request; see src/content.ts.
 *   GET  /api/health     for uptime checks; also says whether this server runs the demo database
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  joinedAt, practiceDays, readHome, readStrategies, readSupportDirectory, SESSION_LIMITS, sessionLimitProblem, sessionUsage,
  type Db, type UserRow,
} from './db.ts';
import { createIdentity, findUserByToken } from './identity.ts';
import { singaporeToday, streakFrom } from './streak.ts';
import type { ApiError, IdentityResponse, Me } from './protocol.ts';

/** Request after `requireUser` has run. */
type AuthedRequest = Request & { user: UserRow };

/** Everything Home shows about the learner, read fresh from the database. */
function toMe(db: Db, user: UserRow): Me {
  return {
    alias: user.alias,
    points: { base: user.pointsBase, bonus: user.pointsBonus },
    roundsDone: user.roundsDone,
    streakDays: streakFrom(practiceDays(db, user.id), singaporeToday()),
    joinedAt: joinedAt(db, user.id) ?? new Date().toISOString(),
    sessions: sessionAllowance(db, user.id),
  };
}

function sessionAllowance(db: Db, userId: string): Me['sessions'] {
  const usage = sessionUsage(db, userId);
  return {
    used: usage.used,
    limit: SESSION_LIMITS.sessions,
    friendUsed: usage.friend,
    friendLimit: SESSION_LIMITS.friend,
    windowHours: SESSION_LIMITS.windowMs / 3_600_000,
    blocked: { random: sessionLimitProblem(usage, 'random'), friend: sessionLimitProblem(usage, 'friend') },
  };
}

function sendError(res: Response, status: number, body: ApiError): void {
  res.status(status).json(body);
}

/** Reads "Authorization: Bearer <token>" and attaches the user, or answers 401. */
function requireUser(db: Db) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    const user = token ? findUserByToken(db, token) : undefined;
    if (!user) {
      sendError(res, 401, { error: 'unauthorised', message: 'This device is not recognised. Reload to start fresh.' });
      return;
    }
    (req as AuthedRequest).user = user;
    next();
  };
}

export function apiRouter(db: Db, options: { demo?: boolean } = {}): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '10kb' })); // small limit: no endpoint needs big bodies

  router.get('/health', (_req, res) => {
    res.json({ ok: true, demo: options.demo === true });
  });

  router.post('/identity', (_req, res) => {
    const { token, user } = createIdentity(db);
    const body: IdentityResponse = { token, me: toMe(db, user) };
    res.status(201).json(body);
  });

  router.get('/me', requireUser(db), (req, res) => {
    res.json(toMe(db, (req as AuthedRequest).user));
  });

  router.get('/support', (_req, res) => {
    res.json(readSupportDirectory(db));
  });

  router.get('/home', (_req, res) => {
    res.json(readHome(db));
  });

  router.get('/strategies', (_req, res) => {
    res.json(readStrategies(db));
  });

  // Unknown /api/* paths get a JSON 404 instead of the client app's HTML.
  router.use((_req, res) => {
    sendError(res, 404, { error: 'not_found', message: 'Not found.' });
  });

  // Any error (malformed JSON, an oversized body, a database fault) answers in the same JSON
  // shape as every other error, never Express's HTML page or a stack trace.
  router.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      sendError(res, err.status ?? 400, { error: 'bad_request', message: 'That request could not be read.' });
      return;
    }
    console.error('API error:', err);
    sendError(res, 500, { error: 'server_error', message: 'Something went wrong on our side. Please try again.' });
  });

  return router;
}
