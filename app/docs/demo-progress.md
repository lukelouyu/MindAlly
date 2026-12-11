# Demo backend: progress log

Task: a repeatable backend demo with 100 fictional users, durable round records, and a check that one server handles 50 simultaneous two-player Friend Mode rooms. Updated after each step. The code is on GitHub at https://github.com/lukelouyu/MindAlly (private, branch `main`); see "Repository" at the end.

## Done

- [x] **Round history** (`server/src/db.ts`, migration 4): new `completed_rounds` table (unique session ID plus round number, listener, talker, completion time, no chat text). `recordCompletedRound` inserts the record and adds 1 to both users' `rounds_done` in one transaction. A repeated save changes nothing.
- [x] **Server** (`server/src/practice.ts`): each practice gets a `sessionId` separate from the room code. The round is saved before the phase update is sent. If the save fails, the practice ends with the new `error` reason. Declined, disconnected, expired and safety-ended rounds never count.
- [x] **Demo flag**: `MINDALLY_DEMO=1`, and `GET /api/health` returns `demo`.
- [x] **Demo fixtures** (`server/scripts/demoFixtures.ts`): 100 users from a fixed seed, all with different aliases. 20 are new (0 rounds); the rest have between 1 and 59 rounds.
- [x] **Demo commands** (`server/scripts/demo.ts`): `npm run demo:seed`, `demo:reset`, `demo:links`, `demo:start`. Tokens are kept in `server/data/demo-identities.json`, which Git ignores.
  - Checked by hand: rerunning the seed keeps progress, and a lost credentials file only re-issues tokens.
  - A reset restores the starting values and keeps the same links.
- [x] **Guard**: `guardDemoFile` refuses a file not named `demo*.sqlite`, the normal database, or a file without the demo marker (`PRAGMA application_id`).
- [x] Tests for the guard and the fixtures (`server/test/demo.test.ts`, 2 passing)
- [x] Client `api.ts`: a `#demo=<token>` link is stripped from the address bar and used only when `/api/health` says `demo: true` and `/api/me` accepts the token. Any old token is backed up to `mindally.token.beforeDemo`.
- [x] Client `Practice.tsx` and `App.tsx`: `/api/me` is re-fetched when the phase goes chat → swap, and when it reaches ended with completed. Type-check is clean. Not yet checked in a browser.
- [x] Persistence tests (`server/test/rounds.test.ts`, 5 passing), covering:
  - Round 1 is saved before the swap update is sent.
  - Round 2 is saved in the same session with the roles swapped.
  - A duplicate save is ignored.
  - A declined or disconnected round doesn't count.
  - Records survive a restart, and no chat text is in the database files.
- [x] `server/scripts/demo-load.ts` (`npm run demo:load`): 100 clients in 50 rooms through the real API and Socket.IO, with AI off. Results are below.
- [x] The reset refuses, with a clear message and without deleting anything, while a server has the file open.

- [x] Browser check (built client served by a demo-mode server on port 8899):
  - A demo link signs in as that demo user and is removed from the address bar.
  - After Round 1, `/api/me` is re-fetched and returns `roundsDone: 1`; after Round 2 it returns 2.
  - A demo link on a server without demo mode is ignored.
- [x] Room idle limit is now an option (`idleMs`), so tests can shorten it; the app still uses 15 minutes.
- [x] Friend Mode code tests (`server/test/friend.test.ts`, 4 passing, stable over 5 repeat runs): a wrong code, a malformed code, an expired code, a third learner turned away from a full room, and two learners racing for the last seat (exactly one wins).
- [x] Room-isolation checks added to `demo:load`, each reported separately: distinct room codes, each guest paired with the intended host, phase updates and messages only from the learner's own room.
- [x] README section "Rehearse the finals demo" with the PowerShell commands.
- [x] Final run: `npm run typecheck` clean, `npm test` 39/39 passing (8 files).

## Load test results

Measured on the development laptop on 11 Dec 2026, Windows 11, Node 24, with the server and all 100 clients on the same machine:

| Run | Rooms completed | Errors | Round 1 phase | Round 2 phase | Swap lag after timer (median / max) | Whole run |
| --- | --- | --- | --- | --- | --- | --- |
| Clean seed, own server, 5 s rounds | 50/50 | 0 | 5.24 s | 5.15 s | 0.05 s / 0.06 s | 11.79 s |
| Repeat without reset, 5 s rounds | 50/50 | 0 | n/a | n/a | n/a | 11.87 s |
| Clean seed, own server, 5 s rounds (after the fix below) | 50/50 | 0 | n/a | n/a | n/a | 11.71 s |
| Clean seed, `--url` to an already running server, 3 s rounds | 50/50 | 0 | n/a | n/a | n/a | 7.03 s |
| Final clean run, with the isolation checks, 5 s rounds | 50/50 | 0 | 5.19 s | 5.16 s | 0.03 s / 0.03 s | 11.46 s |
| Clean seed, own server, 30 s rounds (rehearsal length) | 50/50 | 0 | 30.27 s | 30.19 s | 0.07 s / 0.08 s | 61.43 s |

Every check passed in every run:
- AI was off for 100/100 clients.
- After Round 1: 50 new records, and `/api/me` showed +1 for 100/100.
- After Round 2: 100 records, with each of the 50 sessions holding Round 1 and Round 2 with the roles swapped.
- Every participant gained exactly +2 rounds, measured against the fixture values and against `/api/me` before the run.
- Base points went up by 60 per practice and bonus points were unchanged.

All 14 checks passed in the final two runs, including all 4 isolation checks. The demo database was reset afterwards, so it is clean for the next rehearsal.

Fix after the second run: a repeat run without a reset used to mark "clean start" as FAIL and exit with an error even though every real check passed. It is now a printed note.

## Safety filter additions (11 Dec 2026)

- Two-learner simulator page: `http://localhost:5173/duo.html` (development only).
- Find Support opens for the sender when their message ends the practice.
- Swearing is held by a local rule (`language`); swearing at the partner is a warning.
- Unsafe peer-support phrases live in `server/safety/unsafe-phrases.md` (145 phrases in 9 groups), loaded by `server/src/unsafePhrases.ts`, reloaded on edit.
- Tests: 60/60 pass (11 files); type-check clean. Checked live in the two simulators with AI off. No live Claude call tested (no API key on this machine).

## AI Hint and safety fixes (11 Dec 2026)

- [x] Dependencies: `npm ci` clean (0 vulnerabilities); no new packages. The server reads `MINDALLY_AI` and `ANTHROPIC_API_KEY` from `app/.env` without printing the key; a fake key gave the expected HTTP 401 and fallback.
- [x] AI Hint (`server/src/practiceAI.ts`): Claude answers the partner's latest message (`partnerLatest`), writes one tip and one editable reply, and its tip names the listening skill. Its instructions draw on HAILEY (behavioral-data), mental-wellness-prompts, the team's peer interviews (themes only), a peer-support boundaries deck, the NICRO teen peer-pressure workbook, the Betsy Lehman Center quick reference guide and the CBM Global peer support guide (all paraphrased). The server rejects replies that use brush-offs, false hope, guilt about family, questioning their account, more than one question, or a line the learner already sent.
- [x] Reviewed fallback hints (`server/src/practiceSafety.ts`) are picked by cues in the partner's latest message (space, advice, exam result or finished paper, burden, secrecy, peer pressure, first-time disclosure, asking if it's normal, and more). If the partner says they were misunderstood, the hint apologises first, and it never repeats a line the learner already sent.
- [x] Hint eval: 34 fictional cases in `server/scripts/hintCases.ts`, run by `npm test` and `npm run hint:eval`. All pass with the reviewed hints; the old generic hint failed 26 of 31.
- [x] Client (`Session.tsx`): the hint card clears when the partner sends a new message, and a late hint for an older message is dropped. Checked live in two tabs.
- [x] Safety filter: strong swearing in Hindi/Urdu, Malay, Hokkien and Tamil (for example "madarchod") is now held like English swearing. Checked live: held for the sender, never shown to the partner.
- [x] Final run: `npm test` 105/105 passing (12 files), type-check clean, build clean.
- [ ] Live Claude hints not yet tested: there is no `app/.env` with an API key on this machine. With one, run `npm run hint:eval`.

## Repository (11 Dec 2026)

- [x] Private GitHub repository https://github.com/lukelouyu/MindAlly, branch `main`, holding `app/`, `flow/`, `prototype/`, `assets/`, the development plan and `peer_feedback.sql`.
- [x] Left out by `.gitignore`: `node_modules`, build output, `.env`, local SQLite databases (`server/data/`, `*.sqlite*`) and the 1.6 GB of demo recordings in `prototype/out/`.
- [x] Checked before pushing: no API keys, tokens or personal emails, and no interview respondents' names. The source PDFs and the interview responses file stay outside the repository (copyright and privacy).

## Review follow-up: Phase 1 safety and reliability (11 Dec 2026)

From the external review of the GitHub code (85/100). Items 5.1 to 5.3 are its "critical" gaps.

- [x] **5.1 Session limits are enforced by the server** (slide 15: at most 5 sessions in any 5 hours, at most 2 in Friend Mode). Migration 6 adds `session_starts`, one row per learner per session. A session counts when both learners tap Ready. `startPracticeSession` (`server/src/db.ts`) records it and awards the 60 base points in one transaction, re-checking both learners' limits. Create, Random Mode and joining by code refuse a learner who is over a limit, with a clear message. Leaving after the start keeps the points. `/api/me` returns the allowance, and the Pairing screen shows "This 5-hour window: x / 5 sessions · Friend Mode y / 2", disabling a mode that is full. Checked live: Friend Mode at 2 / 2 is disabled with the reason; Random Mode stays open.
- [x] **5.2 Crisis detection**: tested 31 synthetic lines. Before: 11 indirect or self-harm statements were let through ("better off without me", "took a bunch of pills", "my friend wants to kill herself"), "I just want to die" was missed, and the denial "I'm not going to kill myself" ended the practice. Now:
  - Indirect warning signs and someone else at risk pause the practice; the pause shows mindline 1771 and SOS 1767.
  - Self-harm acts end it.
  - A clear denial pauses instead of ending. A denial alone is not proof of safety, so it isn't let through silently.
  - Figures of speech still pass ("the exam is killing me", "cutting class").
  - The local rules remain a keyword safety net, not a crisis service. A professionally reviewed safety protocol is still needed (see open items).
- [x] **5.3 Honest wording and expiry**:
  - The Report sheet no longer says "a human moderator reviews every report". It now says reports are saved for the MindAlly team and aren't checked in real time.
  - The safety check now says that no one watches chats live and that MindAlly isn't an emergency service.
  - The after-practice transcript kept for rating and late reports is now deleted by its own timer at 30 minutes, instead of waiting for another practice to end.
- [x] Tests: 116/116 passing (13 files), including `test/limits.test.ts` (8 tests) and the crisis groups in `test/localRules.test.ts`. Type-check and build are clean, and the hint eval is still 34/34.
- [x] `demo:load` rerun after the change: all 14 checks pass, 50/50 rooms, 0 errors. The demo database was reset afterwards. The README notes that demo users are bound by the limits too.

Still open from the review (not code-only, or larger features):
- [ ] A professionally reviewed safety protocol and human escalation pathway (needs a qualified reviewer).
- [x] A moderator console with access control and a retention policy for stored reports (done the same day: see "Moderator console and report retention" below).
- [ ] Phase 2: a real-world action screen, the 7-day follow-up, and pre/post competency checks.
- [ ] Phase 3: a scenario library, low-pressure and solo practice modes, and usability testing.

## Moderator console and report retention (11 Dec 2026)

Closes the review's moderation gap: reports were stored, but nobody could review them, there was no access control and nothing expired.

- [x] **Access.** Moderators are listed only on the server, in `MODERATOR_KEYS` in `app/.env`, as a name and the SHA-256 hash of a random 256-bit key. `npm run moderator:key -- "Name"` makes the key and its `.env` line.
  - The console sends the key in its own `X-Moderator-Key` header. Learner tokens are never checked there, so a learner gets 401.
  - With no keys configured, the moderator API answers 404.
  - Why a hashed key rather than moderator accounts: it is the simplest safe option for a small pilot team. Accounts with sign-in and 2FA are the upgrade path.
- [x] **API** (`server/src/routes.ts`), all under `/api/moderation`:
  - list open reports, oldest first, with no chat text
  - open one report: reason, time, aliases and transcript
  - mark it reviewed with one outcome from a fixed list (no action, warning recorded, escalated, duplicate). The moderator's name and the time are recorded, and a report can be reviewed only once (409).
  - Migration 8 adds `status`, `outcome`, `reviewed_at`, `reviewer` and `transcript_deleted_at` to `reports`. Migration 7 is the real-world step work, done in parallel.
- [x] **Console page** `client/moderator.html`: a separate Vite entry that no learner screen links to, marked `noindex`. It creates no learner identity, and learners never download its code. The key is held in memory only, so a reload signs out.
- [x] **Retention.** Transcripts are deleted 30 days after review, or 90 days after the report if nobody reviewed it. The rest of the row (reason, aliases, outcome) stays, with no chat text. The server runs the rule at startup and then every hour, on an `unref`'d timer. The policy is in README "Reports and moderation".
- [x] **Tests.** `test/moderation.test.ts` has 21 tests:
  - access: no key, a learner token as Bearer or as the moderator key, a wrong key, and console off all fail
  - review: list, detail, refused outcomes, record once, unknown ids
  - retention: the 30- and 90-day edges and reports in the pre-migration time format, using an injected clock
  - the startup sweep and the unref'd timer
  - The full suite has 154/154 passing. Type-check and build are clean.
- [x] **Checked in the browser.**
  - On `npm run dev` without keys, the page loads and says the console is switched off.
  - On a separate server with a scratch database and a test key: a wrong key is refused; with the right key, a report opens with its transcript and its deletion date. **Mark reviewed** removes it from the open list and moves the deletion date to 30 days after the review. The learner app still loads from the two-entry build.

Still open: outcomes are records only. The app doesn't warn or block a learner by itself yet, and "escalated" depends on the human escalation pathway that is still to be agreed.

## Real-world step and 1-week check-in (11 Dec 2026)

Phase 2 from the review: the "Act" and "Measure" parts of the Practise, Reflect, Act, Measure loop (pitch slide 10).

- [x] **After the debrief, a separate screen "One real-world step"** (`client/src/screens/practice/RealWorldStep.tsx`), following the prototype's wording and layout. It offers three voluntary steps (check in privately, invite a quieter friend along, share a Find Support option) and "Not this week". It appears whether the debrief was saved or skipped. "Not this week" (or Back) sends and stores nothing. The follow-up question has gone from the debrief, and the debrief's private journal no longer keeps it.
- [x] **Saved on the server against the anonymous identity.** Migration 7 adds `real_world_steps` (`server/src/db.ts`). It stores only fixed ids: the step, when it was chosen, when the check-in opens, the answer and when it was given. It holds no free text, names or chat content, and the database refuses any other value (CHECK constraints). A partial UNIQUE index allows **one open step per learner**. While a step is open, the screen is skipped and Thanks reminds the learner of the step. This means frequent practice never pushes the check-in back.
- [x] **Routes behind `requireUser`** (`server/src/routes.ts`): `GET /api/action`, `POST /api/action` `{ action }` (409 if a step is already open), and `POST /api/action/check-in` `{ outcome }` (409 before the 7 days are up, 404 with no open step). The server's clock decides: `pendingStep`, `chooseStep` and `answerCheckIn` take `now`, and `createApp(db, { now })` lets tests move time forward without waiting a week.
- [x] **Home's 1-week check-in** (`client/src/screens/CheckInCard.tsx`). Seven days later (server time), Home shows an optional card under Let's practise: "Did an opportunity come up? What happened?" The fixed answers are *Yes, I did it*, *I tried, but it was hard*, *No opportunity came up* and *Skip*. Any answer, Skip included, closes the step, so a new one can be picked after the next practice. The card shows a short reply and then closes.
- [x] Tests: `server/test/realWorldStep.test.ts` (15 tests) covers the 7-day gate (one millisecond early is refused), one open step per learner (also enforced by the index), skipping, answering only once, keeping learners apart, fixed ids only, and 401 without a token. The migration test in `db.test.ts` no longer hard-codes the schema version. `npm test` passes 154/154 (15 files, including the moderator work), and the type-check and build are clean.
- [x] **Checked in the browser** on a separate server with 15-second rounds and a scratch database. Two learners finished a Random Mode practice. Learner A saved the debrief and picked the check-in step; Thanks showed "Home asks how it went from Friday, Dec 18". Learner B skipped and chose "Not this week", and nothing was stored. Home showed no card before the 7 days. With the step's dates moved back 7 days in the scratch database, the card appeared. "I tried, but it was hard" was saved as `tried`, and Close removed the card.
- [x] Splash tagline is now "Be a friend. Be a listener. Be a MindAlly" (`client/src/Splash.tsx`). The page description in `index.html` and the web manifest still use the old line.

Still open: pre/post competency checks, and a privacy-safe summary of check-in answers (counts only) to report the "Measure" step.

## Developer test controls and Find Support in the AI Hint (11 Dec 2026)

- [x] **Session limits for testers, outside the app.** Add `SESSION_LIMITS=off` to `app/.env` to turn the limits off on a local `npm run dev` server; any other server ignores it and prints a warning. The Pairing screen then hides the usage line. `npm run limits:reset` (optionally `-- "Alias"`) clears session history and keeps points. There is no button for either in the app.
- [x] Pairing: a 12 px gap between the "Chat and timer unlock" note and the usage line.
- [x] **Find Support in the AI Hint (the Refer step).** When the talker asks about support, the listener's hint names an option from the Find Support directory, lists up to two entries on the hint card and offers **Open Find Support**. The server chooses the entries from what was said. It leaves out university-only and paid services, because the role-play has no real school, and leads with the two 24/7 lines when the talker needs someone now. Claude gets the entries as `supportOptions` and is told to name no other service, number or link. Reviewed hints refer the same way when Claude is off.
- [x] Tests: `test/supportHints.test.ts` (new), 4 Refer cases in `hintCases.ts` (the hint eval now has 38 cases, 38/38 with reviewed hints), a mocked-Claude check that the options are sent only when asked, and a socket test in `practice.test.ts`. With every session's current work combined, `npm test` passes 209/209 (17 files).
- [ ] Not checked in the browser: the running dev app was broken by another session's unfinished account files when I tried.
- Coping strategy cards were already generated from `server/seed/strategies.json`. Edit the file and run `npm run content:seed`; the client holds no card text.


## Settings and optional accounts (11 Dec 2026)

Agreed with the user before building: accounts are **optional** (anonymous practice keeps working), hold a **made-up username, a password and an optional school level** only (no real name, no email), and practice chats keep showing **only the alias**.

- [x] **Settings screen behind Home's profile icon** (`client/src/screens/Settings.tsx`, `#/settings`). It replaces the old profile sheet. It shows the alias with **New alias** (another generated alias, never typed), practising since, streak and rounds, and the privacy note. For a guest it offers Create account / Sign in. With an account, the username and school level can be edited, and it has Change password and Sign out (with a confirmation sheet).
- [x] **Create account and Sign in** (`client/src/screens/AccountForm.tsx`, `#/register` and `#/sign-in`). The username is checked as the learner types, the password has a Show button, and the school level is optional. On Sign in, a warning appears when this device's guest progress would stay behind. Home shows guests a dismissible "Keep your progress" card.
- [x] **Saved on the server.** Migration 9 adds `accounts` (one per identity, `username UNIQUE COLLATE NOCASE`, scrypt `password_hash`, `school_level` limited to the Find Support ids) and `device_tokens` (SHA-256 hashes of tokens for devices signed in later). Creating an account links the device's existing identity, so points, rounds and streak carry over unchanged. `findUserByTokenHash` also accepts device tokens, so practice works from a signed-in device.
- [x] **Routes** (`server/src/routes.ts`): `POST /api/account`, `POST /api/account/sign-in`, `PATCH /api/account`, `POST /api/account/password`, `POST /api/account/sign-out` and `POST /api/me/alias`. All input is validated. Account answers are `no-store`. After 5 wrong passwords a username is locked for 15 minutes. An unknown username is hashed against a dummy, so it is as slow as a wrong password and gets the same answer. A password change signs out other devices. Sign-out is refused for a guest, whose progress would be lost. Hashing, validation and the lockout are in `server/src/account.ts`.
- [x] **Find Support** starts with "I am a…" set to the account's school level. This also works when the page is opened from a link before the learner's details arrive, and it does not override filters the learner has already picked.
- [x] Tests: `server/test/account.test.ts` (36 tests). They cover hash format and salt, verifying the right, wrong and damaged hashes, validation, the lockout, linking with points carried over, case-insensitive duplicate usernames, one account per identity, sign-in on a second device, the same answer for an unknown username and a wrong password, 429 after too many tries, editing, alias re-roll ignoring typed text, password change signing out other devices, sign-out and sign-in again, and a socket test showing that a signed-in device can practise and its partner sees the alias, never the username. With every session's current work, `npm test` passes 210/210 (17 files), and the type-check and build are clean.
- [x] **Checked in the browser** on the running `npm run dev` (slot `?slot=acct`, a throwaway test account in the dev database). Home showed the guest card, the profile icon opened Settings, and New alias changed the alias. The invalid username `1bad` showed the hint. Create account (Poly / ITE) kept the same alias, and changing to University then Save showed "Saved.". Find Support opened with "Profile: University", also after a reload. Sign out made a new guest. A wrong password showed "That username and password don’t match." and the right one brought back the same alias and account. `/duo.html` still shows two learners.

Still open: no password recovery (by design, without email); the lockout is in memory, so it resets when the server restarts and isn't shared between servers; nothing deletes an account yet (a "Delete my account" control would help with PDPA requests); the profile note in `server/seed/home.json` still says MindAlly "never asks for your … school" (still true of school names, but it could mention the optional school level).

## Account tracker for admins (11 Dec 2026)

The user asked for "a backend tracker for managing all accounts safely, so their data can be updated accordingly". They chose **separate admin keys** and all four actions, each written to an audit log.

- [x] **Access: `ADMIN_KEYS`** (`server/src/config.ts`), in the same hashed `Name:sha256` format as `MODERATOR_KEYS` but kept separate. `npm run admin:key -- "Name"` (`server/scripts/admin-key.ts`) makes a key. Requests use the `X-Admin-Key` header. Without admins the API answers 404; with a wrong key, a moderator key or a learner token, 401. Answers are `no-store`. The server prints at startup whether the tracker is on.
- [x] **API** (`server/src/accountAdmin.ts`, mounted at `/api/admin`): list and search (`instr`, so `%` isn't a wildcard), one account with its log, correct username and school level, temporary password (made on the server, shown once, stored only as scrypt), lock and unlock (locking signs out every device), delete, and the latest 100 changes. It never returns a password hash or a token.
- [x] **Migration 10:** `accounts.locked_at`, `must_change_password` and `last_sign_in_at`, plus the table `account_audit` (admin, time, identity, action, which fields). The log holds no passwords and no usernames, so a deleted account leaves only its alias in it.
- [x] **Learner side:**
  - Sign-in refuses a locked account with 403 `account_locked`, checked only after a correct password.
  - Sign-in records `last_sign_in_at`.
  - `Me.account.mustChangePassword` makes Settings open Change password straight away ("Temporary password" field). The learner's own new password clears it.
- [x] **Page** `client/admin.html` with `client/src/admin/AccountTracker.tsx`, as its own Vite build entry, styled like the moderator console. It has a search box and account list, a details panel, a corrections form, and buttons for temporary password, lock/unlock and delete. Delete needs the username typed in. Each account shows its audit log, and recent changes show when no account is open.
- [x] Tests: `server/test/accountAdmin.test.ts` (11 tests). They cover access (404 off; 401 for no key, a wrong key, a moderator key and a learner token), no hashes in answers, search, sign-in and device tracking, corrections with a log that keeps no username values, temporary password (devices signed out, old password refused, flag cleared after a change), lock and unlock (403 only with the right password), deletion (the guest identity keeps its alias and progress, the signed-in device is out, the username is free), and the temporary password format. `npm test` passes 221/221 (18 files), and the type-check and build are clean.
- [x] **Checked in the browser** on a separate server (port 8811, a scratch database and a throwaway admin key; the shared dev server and `.env` were not touched; port 8799 was in use by another scratch server). The key opened the tracker. Changing a school level saved and logged "Test Admin · Edited: school level". The temporary password was shown once and tagged. Signing in with it in the learner app opened Change password at once, and the new password cleared the tag. Through the API, lock gave `account_locked`, unlock allowed sign-in again, and a wrong key got 401. The confirm dialog was stubbed in the page for this check, because the browser pane can't click native dialogs.

Still open: temporary passwords don't expire, and nothing tells the learner about an admin change.

## App icon and opening animation (11 Dec 2026)

The user asked for "app icon and dynamic opening interface, should be green, then it shifted up until green semi circle is shown". The "semicircle" is Home's curved green header (`.home-head-bg`), so the opening animation ends by turning into that header.

### App icon (`client/public/`)

- [x] **`icon.svg`** is the master design (512 × 512 grid, rounded tile `rx="112"`), and the browser uses it as the tab icon. Layers, back to front:
  - a diagonal gradient from `#1b5f4a` at the top left to `#0d2e24` at the bottom right;
  - a soft white glow at the top left (radial, 14 % → 0 % opacity), like the light on Home's header;
  - a **rising semicircle** in `#2a7a5f` at 55 % opacity (`M36 512a220 220 0 0 1 440 0z`, radius 220, centred on the bottom edge), clipped to the rounded tile. It echoes the dome the opening animation ends on;
  - the **brand heart** (the same 24 px path as `Icon name="heart"`) scaled 17× around (256, 258), outline `#f5f1e8` (cream), stroke 2.1, round caps and joins;
  - the **check** inside the heart in lime `#d9e8a0`;
  - a lime **four-point spark** at the top right (`M392 88l11 31 31 11…`), the same idea as the streak spark.
  - Meaning: heart = caring for a friend; check = support done well; semicircle = Home's dome (with the heart on top it also reads as a person, an "ally"); spark = progress and encouragement.
- [x] **PNG sizes**, rendered from square versions of the SVG (no rounded corners, because iOS and Android apply their own mask):
  - `apple-touch-icon.png` 180 × 180 (iPhone home screen)
  - `icon-192.png` 192 × 192 and `icon-512.png` 512 × 512 (Android and install)
  - `icon-maskable-512.png` 512 × 512: heart scaled to 13.6× and the spark to 80 % so they stay inside Android's round safe zone. The semicircle stays full size and anchored to the bottom edge (a scaled one floated above the edge and looked wrong).
- **How the PNGs were made** (repeat this if the icon changes). This is not an npm script, and no dependency was added:
  1. Make the square SVG: remove ` rx="112"` from `icon.svg`. For the maskable one, also change `scale(17)` to `scale(13.6)` and wrap the spark in `translate(256 256) scale(.8) translate(-256 -256)`.
  2. Screenshot it with headless Chrome through a wrapper page: `<img>` fixed at 0,0 and 512 × 512, `body{margin:0}`, `--window-size=700,700`, then crop to (0, 0, 512, 512). Screenshotting the bare SVG left a light strip about 8 px wide on the left edge. Headless Edge wrote no file at all.
  3. Resize with Pillow (LANCZOS) to 192 and 180 and save as RGB PNGs. The repository's `.venv` has Pillow.
- [x] **`manifest.webmanifest`**: name and short_name "MindAlly", the description, `start_url "/"`, `display "standalone"`, `background_color` and `theme_color` `#134a3a`, plus the four icons (192, 512, maskable 512, SVG). With a green background colour, Android's own launch screen is green and runs straight into our animation.
- [x] **`client/index.html`**: added `<link rel="icon" href="/icon.svg" type="image/svg+xml">`, `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`, `<link rel="manifest" href="/manifest.webmanifest">` and `<meta name="apple-mobile-web-app-title" content="MindAlly">`. The `theme-color` `#134a3a` was already there. Vite copies `public/` into `dist/` and the server's `express.static` serves it. On the dev server, `/manifest.webmanifest` gave 200 and `/icon-192.png` gave `image/png`.

### Opening animation (`client/src/Splash.tsx`, styles at the end of `client/src/app.css`)

- [x] **Sequence** (about 2.3 s in all):
  1. **Intro, 1300 ms (`INTRO_MS`).** The whole phone screen is green. CSS keyframes, with timings matched to `INTRO_MS`:
     - The heart outline draws itself (`stroke-dasharray`/`dashoffset` on `pathLength="1"`, 0.75 s, starting at 0.1 s).
     - The lime check ticks in (0.35 s, starting at 0.75 s, slight overshoot).
     - The mark pops in from 70 % scale (0.6 s, spring easing).
     - "MindAlly" (34 px, weight 800) fades up 14 px at 0.5 s, and the tagline does the same at 0.65 s.
     - A lighter green semicircle (`.splash-rise`, 150 % of the screen width, 2:1, `#2a7a5f` at 45 %) rises from below the screen to `translate(-50%, 42%)` from 0.15 s (1 s, `cubic-bezier(.22, 1, .36, 1)`). It is the same shape as on the icon.
  2. **Retract, 800 ms (`RETRACT_MS`).** Web Animations API, easing `cubic-bezier(.65, 0, .35, 1)`, `fill: forwards`. `.splash-bg` animates its height from the full screen to the bottom of `.home-head`, measured live with `getBoundingClientRect` relative to the splash's own top, so a two-line alias (a taller header) still lines up. Bottom corners use `border-radius: 50% Ypx`:
     - 0 % of the way: no curve;
     - 55 %: a 110 px deep curve, so the edge visibly swings;
     - 80 %: 12 px past the target height, with the curve 14 px deeper;
     - 100 %: settles at the target with a 34 px curve (`DOME_DEPTH`, the same as `.home-head-bg`).
     The logo moves up with the green: 40 % of the screen height, scaling to 0.88, with the same easing over 70 % of the retract. It stays fully visible for the first 40 % and then fades, so the green is never empty while it starts to move. The semicircle fades to 0 over 60 % of the retract, so the dome ends plain green like the real header.
  3. **Fade, 240 ms (`FADE_MS`).** The whole splash fades out over the identical real header, and only "Hello, …" appears; there is no visible seam. Pointer events are switched off at the start of the fade so the page is usable straight away. Then `onDone` unmounts it.
- [x] **Same surface as the header**: the texture rules in `app.css` are shared, `.home-head-bg, .splash-bg { … }` and `.home-head-bg::after, .splash-bg::after { … }` (top-left light, deeper shade bottom right, faint grain). The gradients are sized to the element, so at the final size the splash and the header are pixel-identical.
- [x] **Behaviour rules:**
  - Plays **once per page load** (each app open, reload or **Try again**). Changing screens inside the app never replays it, because `App` stays mounted.
  - **Find Support is never delayed.** `App.tsx` starts with `showSplash = route !== 'support'`, so opening the app on Find Support shows no animation.
  - Any **other screen with no dome** (Practice, Settings, sign-in…): the target height is 0, so the green slides off the top completely.
  - **Tap anywhere to skip**: it goes straight to the fade.
  - **Reduce motion** (`prefers-reduced-motion: reduce`): no CSS keyframes and no retract; the finished logo shows for 600 ms, then fades.
  - Screen readers: `aria-hidden="true"`; the page underneath is already rendered and reachable.
  - Development StrictMode mounts effects twice: the cleanup clears the timer and cancels every animation. `onDone` is kept in a ref, so App re-rendering (for example when `/api/me` arrives) never restarts the animation.
- [x] **Sizing**: `.splash` is `position: fixed; inset: 0; z-index: 50`. At 560 px wide and above it copies `.screen`'s geometry (centred, 414 px wide, `min(868px, 100dvh - 48px)` tall, 46 px corners), so on a laptop it sits exactly inside the phone frame. Inside `duo.html`'s 390 px iframes it uses the phone (full-window) rule.
- [x] **`App.tsx`**: the `switch` now assigns `screen`, and the component returns `<>{screen}{showSplash && <Splash onDone={hideSplash} />}</>`. The first screen renders underneath the splash, which is what lets the green land exactly on Home's header. (The account session has since added Settings and AccountForm routes to the same `switch`.)
- **Tagline:** written as "Practise supporting a friend, together." (the `<meta name="description">`). It has since been changed in the working copy, not yet committed, to **"Be a friend. Be a listener. Be a MindAlly"**. This handover's earlier notes and screenshots show the old line. Consider a full stop at the end.

### Checks

- [x] `npx tsc --noEmit` in `client` passed after each change.
- [x] Browser, `npm run dev` (port 5173 with the API on 8787), laptop layout and 375 × 812 phone: the logo drew, the green retracted and landed on the header, "Hello, Steady Heron." appeared, and the console showed no errors. Each stage was checked frame by frame by pausing `document.getAnimations()` and seeking to 0, 250, 420 and 640 ms. Two fixes came from this: the semicircle was still showing inside the dome at the hand-off (now fades), and the logo faded before the green moved (now rides up with it).
- [x] `duo.html` at 1000 px wide: Learner A ("Clever Seal", one-line greeting) and Learner B ("Friendly Kingfisher", two-line greeting, taller header) both played the animation and landed exactly on their own header. No console errors. The browser pane is 800 px wide, so the two phones stack there: use the pane's **1280 × 800** viewport or a normal browser to see them side by side.
- [ ] Not checked: on a real phone (`http://10.40.0.102:5173` on the same Wi-Fi), installing to the home screen (iOS icon, Android maskable crop and launch screen), and the production `npm run build` + `npm start`.

### Running the app (note from this session)

- `npm run dev` in `MindAlly/app` starts both apps through `concurrently`: the server (`tsx watch src/index.ts --dev`, port 8787) and the client (Vite, port 5173, proxying `/api` and `/socket.io`).
- To restart cleanly on Windows, find the processes listening with `Get-NetTCPConnection -State Listen -LocalPort 5173,8787`, walk up to the `concurrently` parent and stop that whole tree with `taskkill /PID <id> /T /F`, then run `npm run dev` again. Stop it before `npm ci`, which fails on locked files while it runs.
- `/api/me` answers 401 to a bare `fetch`. That is expected: the app sends the device token.

Still open: the tagline wording (above); a real-device and install check; a `npm run icons` script would make re-rendering the PNGs repeatable (today it is the manual Chrome + Pillow steps above).

## v0.2 foundational learning and pilot safeguards (11 Dec 2026)

- Home links to About MindAlly and Foundational learning. Learning includes five draft lessons, a separate retryable knowledge assessment, a progress summary and three untimed solo exercises. This also addresses the earlier gap around recording foundational competency. Paired before/after measurement remains open.
- In a regular server, only registered participants on the configured pilot list can start live sessions after passing the assessment. Rehearsals still use the separate demo mode. Migration 11 stores learning progress and temporary live-practice holds against the learner identity.
- During a distress pause, only the sender is offered private support. Both participants can leave and retain base points. An exact severe-conduct match opens a moderator review record with no message text and applies a one-hour live-practice hold against the sender's identity. The other participant sees a neutral ending.
- Verification covered the assessment retry and persistent progress, approval recheck at session start, support before eligibility, withheld messages, and a conduct hold surviving socket reconnect. The 50-room load run used a fresh scratch copy of the rehearsal database. All 14 checks passed with zero errors.
- The README records the pilot setup, migration and remaining stakeholder work. Professional content approval, an operating escalation pathway, participant blocking and appeals, the institutional forum and aggregate outcomes reporting are still open.

## Follow-up implementation (11 Dec 2026)

- [x] **Paired competency checks.** Foundational learning includes optional checks before and after practice. Each has six questions and stores one score. The second check becomes available only after a real, saved round completed by that learner after their first submission. Draft scores appear in the learner's progress and do not change eligibility.
- [x] **Aggregate reporting.** The admin tracker can request whole-pilot averages for paired scores, missing-pair counts and the distribution of latest due seven-day check-ins. It uses the current approved pilot accounts and suppresses totals below 10 participants and breakdowns with populated groups below five. It sends no individual answers or partner details. These are descriptive results.
- [x] **Participant blocking and appeals.** A learner can block a practice partner from Report, ending an active session. Random and Friend Mode both honour blocks in both directions. The learner can remove their own blocks in Settings. Settings also supports one review request per latest conduct hold. A moderator sees the original case reference and can record a decision. The existing hold duration is unchanged by filing an appeal.
- [x] **Live scenario library.** The supervised pilot has three draft scenarios with role prompts and scenario-specific hints. The room creator's saved round count drives rotation. Both learners use the same scenario for both roles. The existing solo exercises and the original rehearsal flow are available.
- [x] **Database migration 12.** Adds versioned scores, learner-owned practice blocks and appeal-to-case links. Existing records and earned points are preserved.
- [ ] **Still pending.** Professional approval and an operating escalation/referral process require a qualified reviewer and an institutional partner. The institutional forum remains informational pending a staffed moderation workflow. Supervised usability, real-device installation and live Claude checks have separate dependencies. Historical account-operation items such as temporary-password expiry and self-service account deletion remain open.
- [x] **Verification.** Type-check and production build passed, with 227 server tests and 3 Playwright tests passing. The load rehearsal completed both rounds in all 50 rooms with 100 fictional learners and 0 errors (14 checks passed).

## QA and CS2111 accessibility (11 Dec 2026)

- Fixed contrast, keyboard focus in and out of dialogs, and focus visibility on launch and after navigation. Updated the practice safety check to explain that reports can retain recent delivered messages.
- Type checks, the production build, 227 server tests, 19 Chrome Playwright tests, and the 50-room load test passed. The [QA and accessibility audit](qa-accessibility.md) records the evidence and the outstanding assistive-technology checks.
