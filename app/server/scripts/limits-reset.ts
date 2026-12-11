/*
 * For developers and testers: clears practice session history so the session limits (5 sessions
 * per 5 hours, 2 in Friend Mode) start again from zero. Points and completed rounds are kept.
 * There is deliberately no button for this in the app.
 *
 *   npm run limits:reset                     every learner in the local database
 *   npm run limits:reset -- "Clever Seal"    only learners with this alias
 *
 * It uses the same database as the server (MINDALLY_DB, default server/data/mindally.sqlite),
 * and it can run while `npm run dev` is running: the next Pairing screen shows the new count.
 */
import { config } from '../src/config.ts';
import { openDb } from '../src/db.ts';

const alias = process.argv.slice(2).join(' ').trim();
const db = openDb(config.dbPath);
try {
  const { changes } = alias
    ? db.prepare('DELETE FROM session_starts WHERE user_id IN (SELECT id FROM users WHERE alias = ?)').run(alias)
    : db.prepare('DELETE FROM session_starts').run();
  const who = alias ? `learners named "${alias}"` : 'all learners';
  console.log(`Cleared ${changes} session record(s) for ${who} in ${config.dbPath}.`);
  console.log('Points and completed rounds are unchanged. Reload the app to see the new session count.');
  if (alias && changes === 0) console.log('No records found: check the alias (it is case-sensitive, e.g. "Clever Seal").');
} finally {
  db.close();
}
