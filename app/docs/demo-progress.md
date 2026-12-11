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
