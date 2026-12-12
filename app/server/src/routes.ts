/*
 * REST API: everything that is a simple request and response. Live practice (pairing, chat,
 * timer) runs over Socket.IO in practice.ts.
 *
 *   POST /api/identity   create an anonymous identity for a new device
 *   GET  /api/me         alias and points for the device's token
 *   GET  /api/support    Find Support directory (public: no token needed, test plan Q01)
 *   GET  /api/strategies Home's coping strategies (public)
 *   GET  /api/home       words in Home's green header (public)
 *   GET  /api/action     the learner's open real-world step, and whether its 1-week check-in is due
 *   POST /api/action     save the step chosen after practice ({ action }); one open step at a time
 *   POST /api/action/check-in   answer the check-in ({ outcome }), only once it is due
 *   POST /api/me/alias  pick a new generated alias (never free text)
 *
 * Optional accounts (src/account.ts): a made-up username and a password, linked to the device's
 * identity so points and rounds carry over. Answers are never cached (Cache-Control: no-store).
 *   POST  /api/account           create one for this device's identity ({ username, password, schoolLevel? })
 *   POST  /api/account/sign-in   no token needed ({ username, password }); answers a new device token
 *   PATCH /api/account           change username and/or school level
 *   POST  /api/account/password  change the password ({ currentPassword, newPassword }); signs out other devices
 *   POST  /api/account/sign-out  this device's token stops working
 *
 * Account tracker for admins (client/admin.html): /api/admin/..., X-Admin-Key from ADMIN_KEYS only.
 * See src/accountAdmin.ts for its routes and safety rules.
 *
 * Moderator console (client/moderator.html). Needs the X-Moderator-Key header, never a learner
 * token; answers 404 when no moderators are configured (MODERATOR_KEYS). See src/moderation.ts.
 *   GET  /api/moderation/reports              open reports, oldest first (no chat text)
 *   GET  /api/moderation/reports/:id          one report with its transcript
 *   POST /api/moderation/reports/:id/review   record an outcome ({ outcome }), once per report
 *
 * Content (support, strategies) is read from the database on each request; see src/content.ts.
 *   GET  /api/health     for uptime checks; also says whether this server runs the demo database
 */
import { conductAppeal, listPracticeBlocks, removePracticeBlock, requestConductAppeal } from './db.ts';
import { practiceMeasurement, savePracticeMeasurement } from './measurement.ts';
import { assessLearning, completeLesson, learningProgress } from './learning.ts';
import { assessment, lessons, safetyAgreement } from './learningContent.ts';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  answerCheckIn, chooseStep, joinedAt, pendingStep, practiceDays, readAbout, readHome, readStrategies, readSupportDirectory,
  SESSION_LIMITS, sessionLimitProblem, sessionUsage, type Db, type SessionLimits, type UserRow,
} from './db.ts';
import { getReport, listOpenReports, REPORT_RETENTION, reviewReport, type ReportRetention } from './db.ts';
import type { Moderator } from './config.ts';
import {
  addDeviceToken, findAccountByUserId, findAccountByUsername, findUserById, insertAccount, recordSignIn, revokeOtherTokens, revokeToken, setAlias,
  setPasswordHash, updateAccount,
} from './db.ts';
import {
  dummyPasswordHash, hashPassword, parseSchoolLevel, passwordProblem, SignInThrottle, usernameProblem, verifyPassword,
} from './account.ts';
import { accountAdminRouter } from './accountAdmin.ts';
import { createIdentity, findUserByToken, generateAlias, hashToken, newToken } from './identity.ts';
import { findModerator, MODERATOR_HEADER } from './moderation.ts';
import { REPORT_OUTCOMES, type ReportOutcome } from './protocol.ts';
import { singaporeToday, streakFrom } from './streak.ts';
import {
  CHECK_IN_OUTCOMES, REAL_WORLD_ACTIONS, type ApiError, type CheckInOutcome, type IdentityResponse, type Me,
  type PendingStepResponse, type RealWorldAction,
} from './protocol.ts';
import { PASSWORD_MAX, type UpdateAccountRequest } from './protocol.ts';

/** `now`: the server's clock. Tests pass their own to check the 7-day check-in without waiting. */
export interface ApiOptions {
  demo?: boolean;
  pilot?: ReadonlySet<string>;
  limits?: SessionLimits; // session limits shown in /api/me; the practice server enforces the same ones
  now?: () => number;
  moderators?: readonly Moderator[]; // from MODERATOR_KEYS; none: the moderator API answers 404
  retention?: ReportRetention; // shown in the console as "transcript deleted on ..."
  signInThrottle?: SignInThrottle; // wrong-password lockout; tests pass their own
  admins?: readonly Moderator[]; // from ADMIN_KEYS; none: the account tracker API answers 404
  /** Development only: usernames that duo.html signs in automatically (MINDALLY_DUO_USERNAMES). */
  duoUsernames?: readonly string[];
}

/**
 * Lets in only a moderator key from the server's list (X-Moderator-Key). Learner tokens are never
 * checked here, so a learner gets 401. With no moderators configured the API pretends not to exist.
 */
function requireModerator(moderators: readonly Moderator[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.set('Cache-Control', 'no-store'); // transcripts must not sit in a browser or proxy cache
    if (moderators.length === 0) {
      sendError(res, 404, { error: 'not_found', message: 'Not found.' });
      return;
    }
    const moderator = findModerator(moderators, req.get(MODERATOR_HEADER) ?? '');
    if (!moderator) {
      sendError(res, 401, { error: 'unauthorised', message: 'That moderator key is not recognised.' });
      return;
    }
    res.locals.moderator = moderator; // Express's place for per-request data
    next();
  };
}

/** True when `value` is one of the fixed ids in `list` (anything else, free text included, is refused). */
function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

/** Request after `requireUser` has run. `tokenHash`: this device's token, hashed (for sign-out). */
type AuthedRequest = Request & { user: UserRow; tokenHash: string };

/** Everything Home shows about the learner, read fresh from the database. */
function toMe(db: Db, user: UserRow, limits: SessionLimits): Me {
  const account = findAccountByUserId(db, user.id);
  return {
    account: account
      ? { username: account.username, schoolLevel: account.schoolLevel, createdAt: account.createdAt, mustChangePassword: account.mustChangePassword }
      : null,
    alias: user.alias,
    points: { base: user.pointsBase, bonus: user.pointsBonus },
    roundsDone: user.roundsDone,
    streakDays: streakFrom(practiceDays(db, user.id), singaporeToday()),
    joinedAt: joinedAt(db, user.id) ?? new Date().toISOString(),
    sessions: sessionAllowance(db, user.id, limits),
  };
}

function sessionAllowance(db: Db, userId: string, limits: SessionLimits): Me['sessions'] {
  const usage = sessionUsage(db, userId, limits);
  const off = limits.sessions === Infinity; // JSON has no Infinity, so say "off" instead of sending a number
  return {
    used: usage.used,
    limit: off ? 0 : limits.sessions,
    friendUsed: usage.friend,
    friendLimit: off ? 0 : limits.friend,
    windowHours: limits.windowMs / 3_600_000,
    resetsAt: usage.oldestAt ? new Date(Date.parse(usage.oldestAt) + limits.windowMs).toISOString() : null,
    friendResetsAt: usage.oldestFriendAt ? new Date(Date.parse(usage.oldestFriendAt) + limits.windowMs).toISOString() : null,
    limitsOff: off,
    blocked: { random: sessionLimitProblem(usage, 'random', limits), friend: sessionLimitProblem(usage, 'friend', limits) },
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
    (req as AuthedRequest).tokenHash = hashToken(token);
    next();
  };
}

/**
 * Builds the `/api` router for learners, content, moderation and development helpers.
 *
 * @param db Open database.
 * @param options Keys, limits, pilot set, clock and development-only settings.
 */
export function apiRouter(db: Db, options: ApiOptions = {}): express.Router {
  const router = express.Router();
  const now = options.now ?? Date.now;
  const limits = options.limits ?? SESSION_LIMITS;
  router.use(express.json({ limit: '10kb' })); // small limit: no endpoint needs big bodies

  router.get('/health', (_req, res) => {
    res.json({ ok: true, demo: options.demo === true });
  });

  router.post('/identity', (_req, res) => {
    const { token, user } = createIdentity(db);
    const body: IdentityResponse = { token, me: toMe(db, user, limits) };
    res.status(201).json(body);
  });

  router.get('/me', requireUser(db), (req, res) => {
    res.json(toMe(db, (req as AuthedRequest).user, limits));
  });

  router.get('/practice-blocks', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ blocks: listPracticeBlocks(db, (req as AuthedRequest).user.id) });
  });
  router.delete('/practice-blocks/:id', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { user } = req as AuthedRequest;
    removePracticeBlock(db, user.id, String(req.params.id));
    res.json({ blocks: listPracticeBlocks(db, user.id) });
  });

  router.get('/conduct-appeal', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(conductAppeal(db, (req as AuthedRequest).user.id));
  });
  router.post('/conduct-appeal', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { user } = req as AuthedRequest;
    if (!requestConductAppeal(db, user.id, now())) {
      sendError(res, 409, { error: 'bad_request', message: 'There is no new hold to appeal.' });
      return;
    }
    res.json(conductAppeal(db, user.id));
  });

  router.get('/measurement', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(practiceMeasurement(db, (req as AuthedRequest).user.id));
  });
  router.post('/measurement', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { user } = req as AuthedRequest;
    if (!savePracticeMeasurement(db, user.id, req.body?.phase, req.body?.answers)) {
      sendError(res, 409, { error: 'bad_request', message: 'This check is unavailable or an answer is missing.' });
      return;
    }
    res.json(practiceMeasurement(db, user.id));
  });

  router.get('/learning', requireUser(db), (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { user } = req as AuthedRequest;
    res.json({
      ...learningProgress(db, user.id, options.pilot),
      lessons: lessons.map(([title, explanation, example, prompt, choices]) => ({ title, explanation, example, prompt, choices })),
      safetyAgreement,
      assessment: assessment.map(([prompt, choices]) => ({ prompt, choices })),
      pilotRequired: options.pilot !== undefined,
    });
  });
  router.post('/learning/lesson', requireUser(db), (req, res) => {
    const { user } = req as AuthedRequest;
    if (!completeLesson(db, user.id, req.body?.lesson, req.body?.answer)) {
      sendError(res, 400, { error: 'bad_request', message: 'Review the lesson and try a different answer.' });
      return;
    }
    res.json(learningProgress(db, user.id, options.pilot));
  });
  router.post('/learning/assessment', requireUser(db), (req, res) => {
    const { user } = req as AuthedRequest;
    if (assessLearning(db, user.id, req.body?.answers, req.body?.agreed) === null) {
      sendError(res, 400, { error: 'bad_request', message: 'Complete the lessons, answer every question and agree to the safety rules.' });
      return;
    }
    res.json(learningProgress(db, user.id, options.pilot));
  });

  router.get('/support', (_req, res) => {
    res.json(readSupportDirectory(db));
  });

  router.get('/about', (_req, res) => {
    res.json(readAbout(db));
  });

  router.get('/home', (_req, res) => {
    res.json(readHome(db));
  });

  router.get('/strategies', (_req, res) => {
    res.json(readStrategies(db));
  });

  // ---- real-world step (after practice) and its 1-week check-in on Home. Fixed ids only.

  router.get('/action', requireUser(db), (req, res) => {
    const body: PendingStepResponse = { step: pendingStep(db, (req as AuthedRequest).user.id, now()) };
    res.json(body);
  });

  router.post('/action', requireUser(db), (req, res) => {
    const action: unknown = req.body?.action;
    if (!isOneOf<RealWorldAction>(REAL_WORLD_ACTIONS, action)) {
      sendError(res, 400, { error: 'bad_request', message: 'Pick one of the steps on the list.' });
      return;
    }
    const step = chooseStep(db, (req as AuthedRequest).user.id, action, now());
    if (!step) {
      sendError(res, 409, { error: 'step_open', message: 'You already have a step for this week. Home asks how it went.' });
      return;
    }
    const body: PendingStepResponse = { step };
    res.status(201).json(body);
  });

  router.post('/action/check-in', requireUser(db), (req, res) => {
    const outcome: unknown = req.body?.outcome;
    if (!isOneOf<CheckInOutcome>(CHECK_IN_OUTCOMES, outcome)) {
      sendError(res, 400, { error: 'bad_request', message: 'Pick one of the answers.' });
      return;
    }
    const result = answerCheckIn(db, (req as AuthedRequest).user.id, outcome, now());
    if (result === 'none') {
      sendError(res, 404, { error: 'no_step', message: 'There is no step to check in on.' });
    } else if (result === 'not_due') {
      sendError(res, 409, { error: 'not_due', message: 'The check-in opens a week after you chose your step.' });
    } else {
      res.json({ ok: true });
    }
  });

  // ---- alias: a learner may swap their generated alias for another generated one (never free
  //      text, so a real name can't reach a practice chat this way). Takes effect next practice.

  router.post('/me/alias', requireUser(db), (req, res) => {
    const { user } = req as AuthedRequest;
    let alias = generateAlias();
    for (let tries = 0; alias === user.alias && tries < 5; tries++) alias = generateAlias();
    setAlias(db, user.id, alias);
    res.json(toMe(db, { ...user, alias }, limits));
  });

  // ---- optional accounts. Passwords are only ever hashed (scrypt) and never logged.

  const account = express.Router();
  const throttle = options.signInThrottle ?? new SignInThrottle();
  account.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // tokens and account details must not sit in a cache
    next();
  });

  /** Answers 429 when this username has had too many wrong passwords lately; returns true if it did. */
  const throttled = (res: Response, username: string): boolean => {
    const waitMs = throttle.waitMs(username, now());
    if (waitMs <= 0) return false;
    const minutes = Math.ceil(waitMs / 60_000);
    res.set('Retry-After', String(Math.ceil(waitMs / 1000)));
    sendError(res, 429, {
      error: 'too_many_attempts',
      message: `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    });
    return true;
  };

  // Create an account for this device's identity: points, rounds and streak stay with it.
  account.post('/', requireUser(db), async (req, res) => {
    const { user } = req as AuthedRequest;
    const { username, password, schoolLevel } = req.body ?? {};
    const problem = usernameProblem(username) ?? passwordProblem(password, username);
    const level = parseSchoolLevel(schoolLevel);
    if (problem || level === undefined) {
      sendError(res, 400, { error: 'bad_request', message: problem ?? 'Pick a school level from the list.' });
      return;
    }
    if (findAccountByUserId(db, user.id)) {
      sendError(res, 409, { error: 'account_exists', message: 'This device already has an account.' });
      return;
    }
    if (findAccountByUsername(db, username)) {
      sendError(res, 409, { error: 'username_taken', message: 'That username is taken. Try another one.' });
      return;
    }
    const result = insertAccount(db, { userId: user.id, username, passwordHash: await hashPassword(password), schoolLevel: level }, now());
    if (result !== 'created') {
      // Another request got there while the password was being hashed.
      const taken = result === 'taken';
      sendError(res, 409, {
        error: taken ? 'username_taken' : 'account_exists',
        message: taken ? 'That username is taken. Try another one.' : 'This device already has an account.',
      });
      return;
    }
    res.status(201).json(toMe(db, user, limits));
  });

  // Sign in on this device. Answers a new token for it; the identity it had before is left as it was.
  account.post('/sign-in', async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password
        || username.length > 64 || password.length > PASSWORD_MAX) {
      sendError(res, 400, { error: 'bad_request', message: 'Enter your username and password.' });
      return;
    }
    if (throttled(res, username)) return;
    const found = findAccountByUsername(db, username);
    // Hash even when the username is unknown, so the answer takes as long either way.
    const ok = await verifyPassword(password, found?.passwordHash ?? (await dummyPasswordHash()));
    const user = found && ok ? findUserById(db, found.userId) : undefined;
    if (!user) {
      throttle.fail(username, now());
      sendError(res, 401, { error: 'wrong_sign_in', message: 'That username and password don’t match.' });
      return;
    }
    throttle.succeed(username);
    if (found!.lockedAt) { // `found` is set whenever `user` is
      // Checked only after the password, so a lock doesn't reveal that the username exists.
      sendError(res, 403, { error: 'account_locked', message: 'This account is locked. Please talk to the MindAlly team.' });
      return;
    }
    recordSignIn(db, user.id, now());
    const token = newToken();
    addDeviceToken(db, user.id, hashToken(token), now());
    const body: IdentityResponse = { token, me: toMe(db, user, limits) };
    res.json(body);
  });

  account.patch('/', requireUser(db), (req, res) => {
    const { user } = req as AuthedRequest;
    if (!findAccountByUserId(db, user.id)) {
      sendError(res, 404, { error: 'no_account', message: 'Create an account first.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const changes: UpdateAccountRequest = {};
    if ('username' in body) {
      const problem = usernameProblem(body.username);
      if (problem) {
        sendError(res, 400, { error: 'bad_request', message: problem });
        return;
      }
      changes.username = body.username as string;
    }
    if ('schoolLevel' in body) {
      const level = parseSchoolLevel(body.schoolLevel);
      if (level === undefined) {
        sendError(res, 400, { error: 'bad_request', message: 'Pick a school level from the list.' });
        return;
      }
      changes.schoolLevel = level;
    }
    if (!updateAccount(db, user.id, changes)) {
      sendError(res, 409, { error: 'username_taken', message: 'That username is taken. Try another one.' });
      return;
    }
    res.json(toMe(db, user, limits));
  });

  account.post('/password', requireUser(db), async (req, res) => {
    const { user, tokenHash } = req as AuthedRequest;
    const found = findAccountByUserId(db, user.id);
    if (!found) {
      sendError(res, 404, { error: 'no_account', message: 'Create an account first.' });
      return;
    }
    const { currentPassword, newPassword } = req.body ?? {};
    const problem = passwordProblem(newPassword, found.username);
    if (typeof currentPassword !== 'string' || currentPassword.length > PASSWORD_MAX || problem) {
      sendError(res, 400, { error: 'bad_request', message: problem ?? 'Enter your current password.' });
      return;
    }
    if (throttled(res, found.username)) return;
    if (!(await verifyPassword(currentPassword, found.passwordHash))) {
      throttle.fail(found.username, now());
      // 403, not 401: the device is still signed in; only the password typed was wrong.
      sendError(res, 403, { error: 'wrong_password', message: 'Your current password isn’t right.' });
      return;
    }
    setPasswordHash(db, user.id, await hashPassword(newPassword));
    revokeOtherTokens(db, user.id, tokenHash, hashToken(newToken())); // other devices must sign in again
    res.json({ ok: true });
  });

  account.post('/sign-out', requireUser(db), (req, res) => {
    const { user, tokenHash } = req as AuthedRequest;
    if (!findAccountByUserId(db, user.id)) {
      // Without an account, signing out would lose this progress for good.
      sendError(res, 409, { error: 'no_account', message: 'Create an account first, so you can sign back in.' });
      return;
    }
    revokeToken(db, user.id, tokenHash, hashToken(newToken()));
    res.json({ ok: true });
  });

  router.use('/account', account);

  /*
   * Development only: automatic sign-in for the two-phone simulator (client/duo.html), so the
   * presentation learners appear in any browser without typing passwords. It exists only when
   * the server runs with --dev AND MINDALLY_DUO_USERNAMES is set in app/.env; otherwise this
   * route answers 404 like any unknown path. Never set that variable on a shared server.
   *   GET  /api/dev/duo        which usernames the phones should be (no tokens)
   *   POST /api/dev/duo/:slot  a new device token for phone 0 or 1
   */
  if (options.duoUsernames?.length) {
    const duo = options.duoUsernames;
    router.get('/dev/duo', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ usernames: duo });
    });
    router.post('/dev/duo/:slot', (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const found = findAccountByUsername(db, duo[Number(req.params.slot)] ?? '');
      const user = found && !found.lockedAt ? findUserById(db, found.userId) : undefined;
      if (!user) {
        sendError(res, 404, { error: 'not_found', message: 'No presentation learner for that phone.' });
        return;
      }
      recordSignIn(db, user.id, now());
      const token = newToken();
      addDeviceToken(db, user.id, hashToken(token), now());
      res.json({ token, alias: user.alias, username: found!.username });
    });
  }

  // ---- account tracker for admins (ADMIN_KEYS, X-Admin-Key). See src/accountAdmin.ts.
  router.use('/admin', accountAdminRouter(db, { admins: options.admins, pilot: options.pilot, now }));

  // ---- moderator console. Every route below needs a moderator key.

  const moderation = express.Router();
  moderation.use(requireModerator(options.moderators ?? []));
  const retention = options.retention ?? REPORT_RETENTION;

  /** The report id from the path, or null when it isn't a positive whole number. */
  const reportId = (req: Request): number | null => {
    const id = Number(req.params.id);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  };

  moderation.get('/reports', (_req, res) => {
    res.json({ reports: listOpenReports(db) });
  });

  moderation.get('/reports/:id', (req, res) => {
    const id = reportId(req);
    const report = id === null ? undefined : getReport(db, id, retention);
    if (!report) {
      sendError(res, 404, { error: 'not_found', message: 'There is no report with that number.' });
      return;
    }
    res.json(report);
  });

  moderation.post('/reports/:id/review', (req, res) => {
    const id = reportId(req);
    const outcome: unknown = req.body?.outcome;
    if (!isOneOf<ReportOutcome>(REPORT_OUTCOMES, outcome)) {
      sendError(res, 400, { error: 'bad_request', message: 'Pick one of the outcomes.' });
      return;
    }
    const reviewer = (res.locals.moderator as Moderator).name;
    const result = id === null ? 'not_found' : reviewReport(db, { id, outcome, reviewer }, now());
    if (result === 'not_found') {
      sendError(res, 404, { error: 'not_found', message: 'There is no report with that number.' });
    } else if (result === 'already_reviewed') {
      sendError(res, 409, { error: 'already_reviewed', message: 'Another moderator has already reviewed this report.' });
    } else {
      res.json(getReport(db, id!, retention));
    }
  });

  router.use('/moderation', moderation);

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
