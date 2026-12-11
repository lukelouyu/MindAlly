/*
 * Makes an admin key for the account tracker (client/admin.html).
 *
 *   npm run admin:key -- "Mr Lim"
 *
 * Works like `npm run moderator:key`, but prints an ADMIN_KEYS line. Admin keys are separate from
 * moderator keys, so report moderators can't see or change accounts. The key is printed once and
 * stored nowhere; app/.env holds only its SHA-256 hash. To revoke an admin, delete their entry.
 */
import { newModeratorKey } from '../src/moderation.ts';

const name = process.argv.slice(2).join(' ').trim();
if (!name || /[,:]/.test(name)) {
  console.error('Usage: npm run admin:key -- "Admin name"   (no commas or colons in the name)');
  process.exit(1);
}
const { key, entry } = newModeratorKey(name); // same key format and hashing as moderator keys
console.log(`Admin key for ${name} (give it to them privately; it is shown only now):\n\n  ${key}\n`);
console.log(`Add this to app/.env, then restart the server:\n\n  ADMIN_KEYS=${entry}\n`);
