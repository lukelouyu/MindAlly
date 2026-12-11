/*
 * npm run content:seed
 *
 * Checks the JSON files in server/seed and writes them into the app database (MINDALLY_DB,
 * default server/data/mindally.sqlite), replacing the previous content in one transaction.
 * Users, points and round history are not touched. Restart is not needed: the API reads the
 * database on every request.
 */
import { config } from '../src/config.ts';
import { seedContent } from '../src/content.ts';
import { openDb } from '../src/db.ts';

const db = openDb(config.dbPath);
try {
  const counts = seedContent(db);
  console.log(`Content seeded into ${config.dbPath}`);
  console.log(`  ${counts.topics} topics, ${counts.strategies} strategies, ${counts.crisisLines} crisis lines, ${counts.services} support services`);
} catch (err) {
  console.error(`Content not changed. ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
