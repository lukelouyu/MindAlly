/*
 * MindAlly server entry point.
 *
 * `createApp` builds the Express app without starting it, so tests can run it on a
 * random port with an in-memory database. Running this file directly starts the server.
 */
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config.ts';
import { ensureContent } from './content.ts';
import { NO_SESSION_LIMITS, openDb, SESSION_LIMITS, type Db, type SessionLimits } from './db.ts';
import { startReportRetention } from './moderation.ts';
import { attachPractice } from './practice.ts';
import { createPracticeAI, type PracticeAI } from './practiceAI.ts';
import { apiRouter, type ApiOptions } from './routes.ts';

/**
 * Builds the Express app: JSON parsing, the API and, in production, the built client.
 *
 * @param db Open database; seeded with content if new.
 * @param options API options such as keys and limits.
 */
export function createApp(db: Db, options: ApiOptions = {}): express.Express {
  ensureContent(db); // a brand-new database gets the content from server/seed
  const app = express();
  app.disable('x-powered-by'); // don't advertise the framework
  app.use('/api', apiRouter(db, options));

  // In production, serve the built React client and let it handle its own routes.
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  }
  return app;
}

/** Creates the HTTP server with the Express app and the Socket.IO practice endpoint attached. */
export function createMindAllyServer(
  db: Db,
  options: {
    ai?: PracticeAI; roundMs?: number; idleMs?: number; limits?: SessionLimits; demo?: boolean;
    pilot?: ReadonlySet<string>;
    moderators?: ApiOptions['moderators']; admins?: ApiOptions['admins']; duoUsernames?: ApiOptions['duoUsernames'];
  } = {},
) {
  const server = createServer(createApp(db, { demo: options.demo, pilot: options.pilot, limits: options.limits, moderators: options.moderators, admins: options.admins, duoUsernames: options.duoUsernames }));
  const io = attachPractice(server, db, options);
  return { server, io };
}

// Start only when run directly (`tsx src/index.ts`), not when imported by a test.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = openDb(config.dbPath);
  const ai = config.practiceAI ? createPracticeAI(config.practiceAI) : undefined;
  const limits = config.sessionLimitsOff ? NO_SESSION_LIMITS : SESSION_LIMITS;
  const pilot = config.demo ? undefined : new Set((process.env.MINDALLY_PILOT_USER_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean));
  // Development only: the duo.html phones sign in as these accounts automatically (see routes.ts).
  const duoUsernames = config.isDev ? (process.env.MINDALLY_DUO_USERNAMES ?? '').split(',').map((name) => name.trim()).filter(Boolean) : [];
  if (!config.isDev && process.env.MINDALLY_DUO_USERNAMES) console.warn('MINDALLY_DUO_USERNAMES is ignored: it only works with --dev.');
  const { server } = createMindAllyServer(db, { ai, pilot, roundMs: config.practiceRoundMs, demo: config.demo, limits, moderators: config.moderators, admins: config.admins, duoUsernames });
  startReportRetention(db); // deletes expired report transcripts now, then every hour (README: Reports and moderation)
  server.listen(config.port, () => {
    console.log(`MindAlly server on http://localhost:${config.port}  (database: ${config.dbPath})`);
    console.log(ai ? 'Practice AI: Claude enabled' : 'Practice AI: local rules and reviewed hints');
    if (config.demo) console.log('Demo mode: demo sign-in links are accepted.');
    if (duoUsernames.length) console.warn(`DUO AUTO SIGN-IN IS ON for ${duoUsernames.join(', ')}: development only.`);
    // Said loudly, so nobody mistakes a testing server for one that enforces the reward limits.
    if (config.sessionLimitsOff) console.warn('SESSION LIMITS ARE OFF (SESSION_LIMITS=off): for development and testing only.');
    if (config.sessionLimitsOffIgnored) console.warn('SESSION_LIMITS=off is ignored: it only works with `npm run dev` or the demo.');
    console.log(config.moderators.length ? `Moderator console: ${config.moderators.length} moderator(s), /moderator.html` : 'Moderator console: off (no MODERATOR_KEYS)');
    console.log(config.admins.length ? `Account tracker: ${config.admins.length} admin(s), /admin.html` : 'Account tracker: off (no ADMIN_KEYS)');
    if (config.practiceRoundMs) console.log(`Rounds last ${config.practiceRoundMs / 1000} seconds (ROUND_SECONDS).`);
    if (process.env.MINDALLY_AI === '1' && !ai) console.warn('Set ANTHROPIC_API_KEY to enable Claude.');
  });
}
