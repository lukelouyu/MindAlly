/*
 * Makes a moderator key for the moderator console.
 *
 *   npm run moderator:key -- "Ms Tan"
 *
 * Prints two things, once:
 *   - the key, which you give to the moderator privately (it is not stored anywhere), and
 *   - the line for app/.env, which holds only the key's SHA-256 hash.
 * To add a second moderator, join the entries with a comma. To revoke one, delete their entry.
 */
import { newModeratorKey } from '../src/moderation.ts';

const name = process.argv.slice(2).join(' ').trim();
if (!name || /[,:]/.test(name)) {
  console.error('Usage: npm run moderator:key -- "Moderator name"   (no commas or colons in the name)');
  process.exit(1);
}
const { key, entry } = newModeratorKey(name);
console.log(`Moderator key for ${name} (give it to them privately; it is shown only now):\n\n  ${key}\n`);
console.log(`Add this to app/.env, then restart the server:\n\n  MODERATOR_KEYS=${entry}\n`);
