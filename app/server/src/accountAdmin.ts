/*
 * Account tracker for admins (client/admin.html): look up every optional account and keep its
 * data correct. Mounted at /api/admin by routes.ts.
 *
 * Access: only keys listed in ADMIN_KEYS (config.ts), sent in the X-Admin-Key header. These are
 * separate from moderator keys, so report reviewers can't see or change accounts. Learner tokens
 * are never accepted. With no admins configured the API answers 404, as if it didn't exist.
 *
 *   GET    /api/admin/accounts?q=text           accounts, newest first; q matches part of a username or alias
 *   GET    /api/admin/accounts/:id              one account and its audit log
 *   PATCH  /api/admin/accounts/:id              correct { username?, schoolLevel? }
 *   POST   /api/admin/accounts/:id/temporary-password   new one-time password, shown once; signs out all devices
 *   POST   /api/admin/accounts/:id/lock         no sign-in until unlocked; signs out all devices
 *   POST   /api/admin/accounts/:id/unlock
 *   DELETE /api/admin/accounts/:id              delete username, password and school level (PDPA request)
 *   GET    /api/admin/audit                     the latest 100 admin changes
 *
 * Safety rules:
 *   - No password hash or device token ever leaves the server. A temporary password is made here,
 *     returned once and stored only as its scrypt hash.
 *   - Every change is written to account_audit with the admin's name: which account, what kind of
 *     change and which fields, never the password or the old/new username.
 *   - Answers are never cached (Cache-Control: no-store).
 */
import { randomInt } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { hashPassword, parseSchoolLevel, usernameProblem } from './account.ts';
import type { Moderator } from './config.ts';
import {
  addAccountAudit, deleteAccount, getAdminAccount, listAccountAudit, listAdminAccounts, revokeAllTokens,
  setAccountLocked, setTemporaryPassword, updateAccount, type Db,
} from './db.ts';
import { pilotImpact } from './measurement.ts';
import { hashToken, newToken } from './identity.ts';
import { findModerator } from './moderation.ts';
import type { AdminAccount, ApiError, TemporaryPasswordResponse, UpdateAccountRequest } from './protocol.ts';

/** HTTP header that carries an admin key. */
export const ADMIN_HEADER = 'x-admin-key';

/** Letters and digits that can't be confused when read aloud or copied (no 0/o, 1/l/i). */
const TEMP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** A temporary password like "k7dm-q2xh-9wfa": 12 random characters, about 59 bits. */
export function temporaryPassword(): string {
  const groups = Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join(''),
  );
  return groups.join('-');
}

function sendError(res: Response, status: number, body: ApiError): void {
  res.status(status).json(body);
}

/** Lets in only a key from ADMIN_KEYS. The admin's name is kept for the audit log. */
function requireAdmin(admins: readonly Moderator[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.set('Cache-Control', 'no-store'); // account details must not sit in a browser or proxy cache
    if (admins.length === 0) {
      sendError(res, 404, { error: 'not_found', message: 'Not found.' });
      return;
    }
    const admin = findModerator(admins, req.get(ADMIN_HEADER) ?? ''); // same hashed-key check as moderators
    if (!admin) {
      sendError(res, 401, { error: 'unauthorised', message: 'That admin key is not recognised.' });
      return;
    }
    res.locals.admin = admin.name;
    next();
  };
}

/**
 * Builds the `/api/admin` router for the account tracker.
 *
 * Every route needs a valid `X-Admin-Key`; the router answers 404 when no admins are configured.
 *
 * @param options Configured admins, the pilot set, and a clock for tests.
 */
export function accountAdminRouter(db: Db, options: { admins?: readonly Moderator[]; pilot?: ReadonlySet<string>; now?: () => number } = {}): express.Router {
  const router = express.Router();
  const now = options.now ?? Date.now;
  router.use(requireAdmin(options.admins ?? []));

  const adminName = (res: Response): string => res.locals.admin as string;
  /** The account from :id, or answers 404 and returns undefined. */
  const accountFrom = (req: Request, res: Response): AdminAccount | undefined => {
    const account = getAdminAccount(db, String(req.params.id));
    if (!account) sendError(res, 404, { error: 'not_found', message: 'There is no account with that id.' });
    return account;
  };
  /** Nobody keeps a session: a replacement hash nobody holds. */
  const signOutEverywhere = (userId: string) => revokeAllTokens(db, userId, hashToken(newToken()));

  router.get('/impact', (_req, res) => {
    res.json({ impact: pilotImpact(db, options.pilot, now()) });
  });

  router.get('/accounts', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 40) : '';
    res.json({ accounts: listAdminAccounts(db, q) });
  });

  router.get('/accounts/:id', (req, res) => {
    const account = accountFrom(req, res);
    if (account) res.json({ account, audit: listAccountAudit(db, account.userId) });
  });

  router.patch('/accounts/:id', (req, res) => {
    const account = accountFrom(req, res);
    if (!account) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const changes: UpdateAccountRequest = {};
    const fields: string[] = [];
    if ('username' in body && body.username !== account.username) {
      const problem = usernameProblem(body.username);
      if (problem) {
        sendError(res, 400, { error: 'bad_request', message: problem });
        return;
      }
      changes.username = body.username as string;
      fields.push('username');
    }
    if ('schoolLevel' in body && body.schoolLevel !== account.schoolLevel) {
      const level = parseSchoolLevel(body.schoolLevel);
      if (level === undefined) {
        sendError(res, 400, { error: 'bad_request', message: 'Pick a school level from the list.' });
        return;
      }
      changes.schoolLevel = level;
      fields.push('school level');
    }
    if (fields.length === 0) {
      res.json({ account });
      return;
    }
    if (!updateAccount(db, account.userId, changes)) {
      sendError(res, 409, { error: 'username_taken', message: 'That username is taken.' });
      return;
    }
    addAccountAudit(db, { admin: adminName(res), userId: account.userId, action: 'edit', fields }, now());
    res.json({ account: getAdminAccount(db, account.userId) });
  });

  router.post('/accounts/:id/temporary-password', async (req, res) => {
    const account = accountFrom(req, res);
    if (!account) return;
    const password = temporaryPassword();
    setTemporaryPassword(db, account.userId, await hashPassword(password));
    signOutEverywhere(account.userId); // whoever had the old password is out
    addAccountAudit(db, { admin: adminName(res), userId: account.userId, action: 'temp_password' }, now());
    const body: TemporaryPasswordResponse = { temporaryPassword: password, account: getAdminAccount(db, account.userId)! };
    res.json(body);
  });

  router.post('/accounts/:id/lock', (req, res) => {
    const account = accountFrom(req, res);
    if (!account) return;
    if (account.lockedAt) {
      sendError(res, 409, { error: 'already_locked', message: 'This account is already locked.' });
      return;
    }
    setAccountLocked(db, account.userId, new Date(now()).toISOString());
    signOutEverywhere(account.userId);
    addAccountAudit(db, { admin: adminName(res), userId: account.userId, action: 'lock' }, now());
    res.json({ account: getAdminAccount(db, account.userId) });
  });

  router.post('/accounts/:id/unlock', (req, res) => {
    const account = accountFrom(req, res);
    if (!account) return;
    if (!account.lockedAt) {
      sendError(res, 409, { error: 'not_locked', message: 'This account is not locked.' });
      return;
    }
    setAccountLocked(db, account.userId, null);
    addAccountAudit(db, { admin: adminName(res), userId: account.userId, action: 'unlock' }, now());
    res.json({ account: getAdminAccount(db, account.userId) });
  });

  router.delete('/accounts/:id', (req, res) => {
    const account = accountFrom(req, res);
    if (!account) return;
    addAccountAudit(db, { admin: adminName(res), userId: account.userId, action: 'delete' }, now());
    deleteAccount(db, account.userId);
    res.json({ ok: true });
  });

  router.get('/audit', (_req, res) => {
    res.json({ entries: listAccountAudit(db) });
  });

  return router;
}
