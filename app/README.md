# MindAlly app

The real two-device version of MindAlly. The pitch prototype in `../prototype` stays unchanged for the finals demo.

**Design and decisions:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Run it

You need Node 24 or newer. From this folder:

```powershell
npm install
```

```powershell
npm run dev
```

This starts the server on port 8787 and the web app on <http://localhost:5173>. To try it on a phone, connect the phone to the same Wi-Fi and open the "Network" address that Vite prints, such as `http://192.168.1.71:5173`.

## Enable and try the AI features

Create a `.env` file beside this README, then restart the server. Git ignores this file.

```dotenv
MINDALLY_AI=1
ANTHROPIC_API_KEY=your_anthropic_api_key
# Optional. The default is claude-haiku-5-5.
# MINDALLY_AI_MODEL=claude-haiku-5-5
```

Open **Let’s practise** in two browser profiles or on two devices. Both learners accept the practice rules. One creates a room, the other enters the code, and both select **Ready**. Ask for **AI Hint** and choose **Use hint** to put the suggestion in the draft. When either learner sends a message, the server runs local safety rules and asks Claude about messages that pass those rules.

The hint coaches one move and suggests one reply you can use, edit or ignore. It answers the partner's latest message: it acknowledges a worry without guessing the outcome, accepts a request for space, and offers one small idea when asked for advice. When the partner asks about support ("who could I talk to?", "should I see a counsellor?"), the listener's hint also lists entries from the Find Support directory, with an **Open Find Support** button. The server picks them from `server/seed/support.json` to fit what was said: an online option if they worry people will find out, peer supporters if they want someone their age, a 24/7 line first if they need someone now. Claude may name only those entries, never another service, number or link (`server/src/supportHints.ts`). To check hint quality, run `npm run hint:eval`. It covers 38 fictional conversations in `server/scripts/hintCases.ts`: the core cases (exam worry, space, advice, off-topic), themes from the team's peer interviews, scenarios adapted from peer-support boundary training and the NICRO teen peer-pressure workbook, and one case per listening skill from two peer-support guides (Betsy Lehman Center quick reference, CBM Global). Those guides' skills (reflect, affirm, normalise, encourage, empower, follow up) are also in Claude's hint instructions, and each hint's coaching names the skill it uses. It prints each suggestion, whether it came from Claude or the reviewed fallback (and why it fell back), and any problems. The same cases run in `npm test` with Claude mocked.

Use fictional inputs. When AI is enabled, the server sends Claude the fictional scenario, the assigned role, up to three recent turns, and the candidate message for moderation. The consent screen discloses model processing. Local rules screen for common identifiers first, and the server keeps the conversation in memory until the round changes or ends. With AI disabled, or if a request fails, practice uses local rules and reviewed hints. The hint card shows which source it used.

### Unsafe phrase list

The local rules also hold phrases that make peer support feel unsafe: encouraging self-harm, threats, attacks on someone's worth, shame and blame, dismissing feelings, mental-health labels, pressure to share, and (for the Listener) toxic positivity and unsolicited advice. The list is a Markdown file, [`server/safety/unsafe-phrases.md`](server/safety/unsafe-phrases.md). Each group sets what happens (end, pause, warning or a coaching cue) and the note the sender sees. Add a phrase as a new `-` bullet and save: the running server picks it up on the next message. Then run `npm test`, which checks that every phrase is held and that a set of kind sentences still gets through. Swearing, contact details and first-person risk statements are built-in rules in `server/src/practiceSafety.ts`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Server and client with live reload |
| `npm test` | Server tests (Vitest), using an in-memory database |
| `npm run typecheck` | TypeScript checks for server and client |
| `npm run hint:eval` | Runs the synthetic AI Hint cases against Claude (or the reviewed hints when AI is off) |
| `npm run moderator:key -- "Name"` | Makes a moderator key for the moderator console (see Reports and moderation) |
| `npm run content:seed` | Checks the JSON files in `server/seed` and writes them into the database. Run it after editing any of them |
| `npm run build` then `npm start` | Production: the server also serves the built client on one port (`PORT`, default 8787) |

## Two learners side by side

While `npm run dev` is running, open <http://localhost:5173/duo.html>. It shows two phones, Learner A and Learner B, each with its own anonymous identity, so they can pair and practise with each other in one browser window. For Friend Mode, A creates a room and B enters the code. For Random Mode, both tap **Find a partner** with the same round length. Above each phone, **Home** and **Reload** reset that phone's screen, and **New identity** starts it as a brand-new learner.

Use it to check the safety features with synthetic messages:
- A message with a phone number or email is held and never reaches the partner.
- An AI Hint shows only to the learner who asked, and **Use hint** only fills their draft.
- A pause needs both learners to tap **Continue practice**.
- A serious-risk message ends the practice: the sender sees Find Support and the partner sees a neutral message.

This page is for development only and isn't part of `npm run build`.

## Practise on your own with a test partner

Random Mode pairs only two learners who are both searching with the same round length, so on your own **Find a partner** keeps waiting. A test partner is a second learner, with its own alias, that pairs with you. While `npm run dev` is running, open a second PowerShell window in this folder:

```powershell
npm run partner
```

Then tap **Find a partner** in the app. Any round length from 5 to 10 minutes works: the partner moves through each one until it meets you. Once paired it taps **Ready**, answers in its role with a few fictional lines, swaps roles, rates the debrief 4 stars, and waits for your next practice. Stop it with Ctrl+C.

To practise Friend Mode instead, create a room in the app and give the partner its code:

```powershell
npm run partner -- --code ABC234
```

Other options: `--role listener` (the partner listens first), `--minutes 7` (match only 7-minute rounds), `--new` (a brand-new identity with a new alias), and `--demo 2` (act as demo user 2 while `npm run demo:start` is running). The partner keeps the same identity between runs in `server/data/test-partner.json`, which Git ignores.

## Testing without session limits

The server enforces the pitch's limits: at most 5 practice sessions in any 5 hours, at most 2 of them in Friend Mode. Developers and testers control them from outside the app. There is deliberately no button for this in the app.

- **Turn the limits off** on your own development server by adding `SESSION_LIMITS=off` to `app/.env`, then restart `npm run dev`. The server prints a warning while they are off, and the Pairing screen hides the usage line. This only works with `npm run dev` or the demo; any other server ignores it, so a real deployment always enforces the limits.
- **Start the count again** without turning the limits off. This keeps points and completed rounds, and works while the dev server runs:

```powershell
npm run limits:reset
```

```powershell
npm run limits:reset -- "Clever Seal"
```

The first clears everyone's session history in the local database; the second clears it only for learners with that alias. The two-learner page (`/duo.html`) also has **New identity**, which gives a fresh learner with no history.

## Rehearse the finals demo

The demo uses its own database, `server/data/demo.sqlite`, holding 100 fictional users with fixed aliases and a mix of starting rounds and points (20 are brand new). It never touches the normal database `server/data/mindally.sqlite`. The demo runs with AI off, so it needs no API key, and with short rounds through `ROUND_SECONDS`. Run these from this folder (`MindAlly/app`) in PowerShell.

Session limits apply to demo users too: each one can start at most 5 practice sessions in any 5 hours, and at most 2 of them in Friend Mode. If a rehearsal uses the same demo links more often, run `npm run demo:reset` first (or use other links), and run `npm run demo:load` at most twice between resets.

**1. Create the demo users.** This is safe to run again: it adds missing users and never changes anyone's progress.

```powershell
npm run demo:seed
```

The sign-in tokens go to `server/data/demo-identities.json`. Git ignores that file, so keep it on this computer and don't share it.

**2. Start the app on the demo database.** Stop any other `npm run dev` first, because the demo uses the same ports (8787 and 5173). Rounds last 60 seconds and AI is off.

```powershell
npm run demo:start
```

For 30-second rounds instead, set `ROUND_SECONDS` in the same window first:

```powershell
$env:ROUND_SECONDS = '30'; npm run demo:start
```

**3. Open two demo identities.** In a second PowerShell window, print the sign-in links for demo users 1 and 2:

```powershell
npm run demo:links
```

Open each link in a different browser profile, or in a normal window and a private window. Each browser then becomes that demo user. A link only works while `npm run demo:start` is running; a normal server ignores it. If that browser already had a MindAlly identity, its token is kept under `mindally.token.beforeDemo`. To pick other users, or to open the app from a phone on the same Wi-Fi, give the numbers and Vite's "Network" address:

```powershell
npm run demo:links -- 3 4 http://192.168.1.71:5173
```

Then run a Friend Mode practice: one browser creates a room, the other enters the code, and both select **Ready**. When Round 1 ends and the roles swap, and again when Round 2 completes, the app re-fetches the user's numbers, so Home already shows the new rounds count.

**4. Check that one server handles 50 rooms at once.** This starts its own server on a free port with AI off and 5-second rounds. It signs in all 100 demo users through the real API and Socket.IO, runs 50 Friend Mode rooms at the same time through both rounds, and prints PASS or FAIL for each check, the error count and the timings. You don't need to stop `npm run demo:start` first.

```powershell
npm run demo:load
```

Run the reset (step 5) first for a clean run: every user's count is then also checked against their starting value. To test a server that is already running, for example the one from step 2 on the presentation laptop:

```powershell
npm run demo:load -- --url http://localhost:8787
```

**5. Reset for the next rehearsal.** This puts every demo user back to their starting progress and keeps the same sign-in links. Stop `npm run demo:start` first, because Windows can't delete a database that is in use. The reset refuses any file that isn't the demo database.

```powershell
npm run demo:reset
```

Each finished round is saved in the `completed_rounds` table, with a session ID (not the room code), the round number, the listener, the talker and the completion time. Chat text is never stored there. A round counts only when its timer runs out: a declined, expired or disconnected round does not count.

## Reports and moderation

When a learner taps **Report**, the server saves the reason, both aliases and the last 20 messages of that practice (the only chat text MindAlly ever stores). Moderators read and close reports in the **moderator console**, a separate page that no learner screen links to: `/moderator.html` (<http://localhost:5173/moderator.html> with `npm run dev`).

**Access.** The console is switched off until a moderator key is configured, and the API answers 404 until then. To add a moderator, run this from this folder:

```powershell
npm run moderator:key -- "Ms Tan"
```

It prints a random key once, for you to give that moderator privately, and a `MODERATOR_KEYS=Name:hash` line to put in `.env`. Restart the server after editing `.env`. The `.env` file holds only the SHA-256 hash, so a copy of it lets nobody in. Join several moderators with commas, for example `MODERATOR_KEYS=Ms Tan:hash1,Mr Lim:hash2`. To revoke a moderator, delete their entry and restart. The console sends the key in an `X-Moderator-Key` header. Learner tokens are never accepted, so a learner who calls the moderator API gets 401. The page keeps the key only while the tab is open; reloading signs out. Answers are sent with `Cache-Control: no-store`.

**Review.** The console lists open reports, oldest first. Opening one shows the reason, time, aliases and transcript. **Mark reviewed** records one outcome from a fixed list, together with the moderator's name and the time:

- No rule broken: no action
- Rule broken: warning recorded
- Safety concern: escalated to a responsible adult (follow the pilot's escalation pathway outside the app)
- Duplicate or mistaken report

A report can be reviewed only once, so a second moderator gets "already reviewed" instead of overwriting the first decision. The outcome is a record only: the app does not yet warn or block a learner by itself.

**Retention policy.**
- A reviewed report's transcript is deleted **30 days after the review**.
- An unreviewed report's transcript is deleted **90 days after the report**, so nothing is kept forever even if nobody reviews it. The report then stays open without its transcript.
- After deletion the row keeps the reason, aliases, times, outcome and reviewer, but no chat text.
- The server applies the policy when it starts and then every hour. The periods are `REPORT_RETENTION` in `server/src/db.ts`, and the timer is in `server/src/moderation.ts`.
- The console shows, for each report, when its transcript will be deleted.

## Settings and optional accounts

MindAlly still works without an account: a new device gets a random token and a generated alias, and can practise straight away. An account is optional. It keeps the learner's points, rounds and streak and lets them sign in on another device.

**Settings.** The round profile icon on Home opens Settings (`#/settings`). The screen shows:
- the alias, with **New alias**, which picks another generated alias (it is never typed, so a real name can't reach a practice chat this way);
- the learner's numbers (practising since, streak, rounds);
- for a guest, **Create account** and **I already have an account**;
- with an account, the username and school level (both editable), **Change password** and **Sign out**.

Home also shows a guest a small "Keep your progress" card with **Create account**. **Not now** hides it on that device.

**What an account holds.** Many learners are under 18 and the PDPA applies, so an account holds very little:
- a **username** the learner makes up (3–20 letters, numbers or `_`, starting with a letter; case is ignored when comparing);
- a **password**, stored only as a salted **scrypt** hash (`N = 2^15`, `server/src/account.ts`);
- optionally, a **school level** (Secondary, JC / MI, Poly / ITE, University, Working adult), which presets Find Support's "I am a…" filter.

There is no real name, no email and no school name. The username is never sent to a practice partner or shown in reports: partners and moderators only ever see the alias. Without an email there is **no password reset**, and the screens say so.

**How it links.** Creating an account attaches it to the device's current identity (migration 9, table `accounts`), so nothing is copied and progress carries over. Signing in on another device gives that device its own random token, stored only as a SHA-256 hash in `device_tokens`. Practice accepts it like any device token. A guest identity that was on that device stays behind with its own progress; the Sign in screen warns about this when the guest has points. Signing out stops that device's token working and starts a fresh guest. Changing the password signs out every other device.

**Abuse limits.** After 5 wrong passwords for a username, sign-in for that username is locked for 15 minutes (in memory, `SignInThrottle`). An unknown username takes as long to refuse as a wrong password and gets the same answer, so sign-in doesn't reveal which usernames exist (Create account still says when a username is taken, because the learner has to pick another). Account answers are sent with `Cache-Control: no-store`, and passwords are never logged.

| Route | What it does |
| --- | --- |
| `POST /api/account` | Create an account for this device's identity: `{ username, password, schoolLevel? }` |
| `POST /api/account/sign-in` | `{ username, password }`. Returns a new device token and the learner's details |
| `PATCH /api/account` | Change `username` and/or `schoolLevel` |
| `POST /api/account/password` | `{ currentPassword, newPassword }`. Other devices are signed out |
| `POST /api/account/sign-out` | This device's token stops working (refused for a guest, whose progress would be lost) |
| `POST /api/me/alias` | Pick a new generated alias |

Tests: `server/test/account.test.ts`.

## Account tracker for admins

A separate, key-protected page for looking up every account and keeping its data correct: `/admin.html` (<http://localhost:5173/admin.html> with `npm run dev`). No learner screen links to it.

**Access.** Admin keys are **separate from moderator keys**, so someone who reviews reports can't see or change accounts. The tracker is switched off until a key is configured, and its API answers 404 until then. To add an admin, run this from this folder:

```powershell
npm run admin:key -- "Mr Lim"
```

It prints a random key once, for you to give that admin privately, and an `ADMIN_KEYS=Name:hash` line for `.env`. Restart the server after editing `.env`. Only the SHA-256 hash is stored. Join several admins with commas, and delete an entry to revoke it. The page sends the key in an `X-Admin-Key` header and keeps it only while the tab is open. Learner tokens and moderator keys get 401.

**What it shows.** Every account, newest first, with a search by part of a username or alias. For each account: username, alias, school level, when it was created, last sign-in, how many other devices are signed in, rounds and points, and its status. It never shows a password hash or a device token.

**What an admin can change.** Each change asks for confirmation:
- **Correct the username or school level**, for example a username that is someone's real name.
- **Set a temporary password**, the only recovery path because there is no email. The server makes a random one (like `k7dm-q2xh-9wfa`) and shows it once. The old password stops working and every device is signed out. When the learner signs in with it, Settings asks them to choose their own.
- **Lock or unlock.** A locked account is signed out everywhere and can't sign in. The learner sees "This account is locked", and only after a correct password, so the lock doesn't reveal that the username exists.
- **Delete the account**, for example for a PDPA request. The admin types the username to confirm. The username, password and school level are removed, and devices that signed in with the password are signed out. The device that created the identity carries on as a guest with its points; nothing links it to a username any more.

**Audit log.** Every change is recorded in `account_audit` (migration 10) with the admin's name, the time, the identity and the kind of change. For corrections it records only which fields changed. It never stores a password, the old or new username, or anything once an account is deleted beyond its alias. The tracker shows each account's log and the 100 latest changes.

| Route (all need `X-Admin-Key`) | What it does |
| --- | --- |
| `GET /api/admin/accounts?q=` | List or search accounts |
| `GET /api/admin/accounts/:id` | One account and its audit log |
| `PATCH /api/admin/accounts/:id` | Correct `username` and/or `schoolLevel` |
| `POST /api/admin/accounts/:id/temporary-password` | New temporary password, shown once |
| `POST /api/admin/accounts/:id/lock`, `/unlock` | Lock or unlock |
| `DELETE /api/admin/accounts/:id` | Delete the account |
| `GET /api/admin/audit` | The 100 latest admin changes |

Code: `server/src/accountAdmin.ts`, `client/admin.html`, `client/src/admin/`. Tests: `server/test/accountAdmin.test.ts`.

## Folders

| Path | Contents |
| --- | --- |
| `server/src/protocol.ts` | Shared types: the contract between server and client |
| `server/src/routes.ts` | REST API |
| `server/src/db.ts` | All SQL. The database file is `server/data/mindally.sqlite` and is ignored by Git |
| `server/src/moderation.ts` | Moderator key check and the report retention timer |
| `client/moderator.html`, `client/src/moderator/` | Moderator console page (not linked from the learner app) |
| `server/src/identity.ts` | Anonymous device identity and generated aliases |
| `server/src/account.ts` | Optional accounts: password hashing (scrypt), validation, sign-in lockout |
| `server/src/accountAdmin.ts` | Account tracker API for admins (ADMIN_KEYS) |
| `client/admin.html`, `client/src/admin/` | Account tracker page (not linked from the learner app) |
| `server/seed/` | App content as JSON. Includes the About guide (`about.json`), Home header lines (`home.json`), coping strategies (`strategies.json`) and the Find Support directory (`support.json`). Run `npm run content:seed` after editing these files. New databases are seeded automatically. |
| `server/src/content.ts` | Checks the seed files and loads them into the database |
| `server/safety/unsafe-phrases.md` | Phrases held in practice chat, read by `server/src/unsafePhrases.ts` |
| `server/scripts/demo.ts`, `demoFixtures.ts` | Demo commands and the 100 fixed demo users |
| `server/scripts/demo-load.ts` | The 50-room load check (`npm run demo:load`) |
| `client/src/screens/` | One file per screen |

## Build progress

| Step | Status |
| --- | --- |
| 1. Project skeleton, Home, Find Support | Done |
| 2. Safety check and pairing | Friend Mode with room codes |
| 3. Live role-play, timer, swap, Decline | Working in Friend Mode |
| 4. Safety filter and pause | Working in Friend Mode |
| 5. Claude AI hints and check | Available with server credentials |
| 6. Debrief, points, real-world step, follow-up | |
| 7. Tests, QA run, launch prep | |

## MindAlly v0.2 pilot workflow

Use Node 24 or newer. From this directory, run `npm ci`, `npm run build` and `npm start`. For UI development, use `npm run dev` after stopping any earlier dev server. Use `npm run demo:start` for the separate, fictional rehearsal database described above.

1. Open **Foundational learning** from Home. Complete the five draft lessons, then take the untimed knowledge assessment and acknowledge the safety rules. The demonstration pass mark is 4 out of 5. Learners can return to the lessons and retry without a penalty. **Try untimed solo practice** and **Find Support** are available before approval.
2. For a supervised pilot, have participants register with a made-up username. The organiser verifies eligibility for a single group under the institution's safeguarding policy and obtains the approved account IDs from the admin API. Set `MINDALLY_PILOT_USER_IDS` to those comma-separated IDs and restart the server. An empty list keeps live practice closed. The server checks the same rules for Random Mode, Friend Mode and joining by code, and checks again before recording the start. Keep the rehearsal server and credentials separate from participant data.
3. In live practice, a potential distress pause stops the timer and holds the message. Only the sender receives the private support prompt. Both participants must request continuation after a pause. An apparent serious disclosure ends practice and offers direct support. Existing base points are kept.
4. An exact match to a listed severe conduct phrase ends practice and places a one-hour hold on that identity. The moderator console receives an automatic review record with no held text. The hold expires automatically. A review record alone does not send anything to a counsellor or impose a permanent sanction.
5. Home still offers the optional seven-day check-in for a chosen real-world action. **Your progress** under Foundational learning shows actual lesson and assessment results and the learner's completed rounds.

Migration 11 adds two tables. `learning_progress` stores a lesson bitset, the latest assessment score and whether the learner has passed, keyed by the existing identity and content version. `practice_restrictions` stores the time until which a user cannot start live practice. Existing accounts, sessions and points carry forward. Back up the SQLite file before deployment and increment the learning version when changing the assessed curriculum.

### Verification

- `npm run typecheck`, `npm test` and `npm run build` check the server types, server regressions and production client.
- Run `npx playwright install chromium` once, then `npm run test:e2e`. To use a locally installed Chrome on PowerShell, set `$env:PLAYWRIGHT_CHANNEL='chrome'`. Playwright starts a scratch server with an in-memory database. It covers the mobile learning flow, retry, saved progress, the pilot gate and public support access.
- Singapore crisis contacts in Find Support were checked on 11 December 2026 against the [Ministry of Health mental health services directory](https://www.moh.gov.sg/seeking-healthcare/find-a-facility-or-service/mental-health-services/) and [Samaritans of Singapore services](https://www.sos.org.sg/our-services/).

### Stakeholder feedback and proposal coverage

| Feedback | Implemented or retained | Pending |
| --- | --- | --- |
| Interview context | About MindAlly guides learners through their first lesson, solo practice, and finding support. | Broader research and evaluation |
| Listener suitability and harmful comments | Draft learning, competency gate, organiser approval, private coaching, server message holds and a time-limited conduct review path | Professional review, richer moderation and appeals, and participant blocking |
| Crisis disclosure | Private support cue, timer interruption, independent exit, public support directory and no conduct hold for disclosures | A reviewed escalation and referral protocol |
| Forum governance | The existing forum preview remains informational. | Moderated institution communities |
| Course and practice governance | Five marked draft lessons and three untimed, fictional solo scenarios | Professional approvals, a publishing workflow, and a broader live scenario library |
| Impact measurement | Personal results, practice rounds and the existing voluntary seven-day check-in | Paired pre/post measurement, aggregate reporting and accessibility evaluation |
| Resources and partnerships | About MindAlly lists the staffing and review roles a pilot needs. | Agreements and trained staffing |

The role-play and learning flows can be demonstrated with synthetic users. Institutional use requires professional content and safety review and an approved operating protocol. The latest assessment is a knowledge check. It does not measure changes attributable to live practice.

### Follow-up features

- **Foundational learning → Optional practice checks.** Save the before-practice check, complete a live round, then return for the after-practice check. The separate 80% eligibility assessment is still required for live pilot access.
- **Practice → Report → Block this practice partner.** Confirm to avoid future pairings. **Settings → Practice safety** lists your blocks and lets you undo them. If your latest conduct hold is eligible for review, use **Request a review** in the same section. The request is queued and the hold expires on its existing timer.
- **Admin tracker → Pilot impact.** Load paired-score averages and check-in totals for the configured group. The minimum group size is 10, and small populated result groups are suppressed. The panel shows descriptive results using the latest due check-in for each account.
- Migration 12 adds `practice_measurement`, `practice_blocks` and `conduct_appeals`. Live pilot scenarios are draft material and use the same scenario on both devices.
