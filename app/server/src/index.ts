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
import { openDb, type Db, type SessionLimits } from './db.ts';
import { attachPractice } from './practice.ts';
import { createPracticeAI, type PracticeAI } from './practiceAI.ts';
import { apiRouter } from './routes.ts';

export function createApp(db: Db, options: { demo?: boolean } = {}): express.Express {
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

export function createMindAllyServer(
  db: Db,
  options: { ai?: PracticeAI; roundMs?: number; idleMs?: number; limits?: SessionLimits; demo?: boolean } = {},
) {
  const server = createServer(createApp(db, { demo: options.demo }));
  const io = attachPractice(server, db, options);
  return { server, io };
}

// Start only when run directly (`tsx src/index.ts`), not when imported by a test.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = openDb(config.dbPath);
  const ai = config.practiceAI ? createPracticeAI(config.practiceAI) : undefined;
  const { server } = createMindAllyServer(db, { ai, roundMs: config.practiceRoundMs, demo: config.demo });
  server.listen(config.port, () => {
    console.log(`MindAlly server on http://localhost:${config.port}  (database: ${config.dbPath})`);
    console.log(ai ? 'Practice AI: Claude enabled' : 'Practice AI: local rules and reviewed hints');
    if (config.demo) console.log('Demo mode: demo sign-in links are accepted.');
    if (config.practiceRoundMs) console.log(`Rounds last ${config.practiceRoundMs / 1000} seconds (ROUND_SECONDS).`);
    if (process.env.MINDALLY_AI === '1' && !ai) console.warn('Set ANTHROPIC_API_KEY to enable Claude.');
  });
}
