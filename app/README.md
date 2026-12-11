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

The hint coaches one move and suggests one reply you can use, edit or ignore. It answers the partner's latest message: it acknowledges a worry without guessing the outcome, accepts a request for space, and offers one small idea when asked for advice. To check hint quality, run `npm run hint:eval`. It covers 31 fictional conversations in `server/scripts/hintCases.ts`: the core cases (exam worry, space, advice, off-topic), themes from the team's peer interviews, scenarios adapted from peer-support boundary training and the NICRO teen peer-pressure workbook, and one case per listening skill from two peer-support guides (Betsy Lehman Center quick reference, CBM Global). Those guides' skills (reflect, affirm, normalise, encourage, empower, follow up) are also in Claude's hint instructions, and each hint's coaching names the skill it uses. It prints each suggestion, whether it came from Claude or the reviewed fallback (and why it fell back), and any problems. The same cases run in `npm test` with Claude mocked.

Use fictional inputs. When AI is enabled, the server sends Claude the fictional scenario, the assigned role, up to three recent turns, and the candidate message for moderation. The consent screen discloses model processing. Local rules screen for common identifiers first, and the server keeps the conversation in memory until the round changes or ends. With AI disabled, or if a request fails, practice uses local rules and reviewed hints. The hint card shows which source it used.

### Unsafe phrase list

The local rules also hold phrases that make peer support feel unsafe: encouraging self-harm, threats, attacks on someone's worth, shame and blame, dismissing feelings, mental-health labels, pressure to share, and (for the Listener) toxic positivity and unsolicited advice. The list is a Markdown file, [`server/safety/unsafe-phrases.md`](server/safety/unsafe-phrases.md). Each group sets what happens (end, pause, warning or a coaching cue) and the note the sender sees. Add a phrase as a new `-` bullet and save: the running server picks it up on the next message. Then run `npm test`, which checks that every phrase is held and that a set of kind sentences still gets through. Swearing, contact details and first-person risk statements are built-in rules in `server/src/practiceSafety.ts`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Server and client with live reload |
| `npm test` | Server tests (Vitest), using an in-memory database |
| `npm run typecheck` | TypeScript checks for server and client |
| `npm run hint:eval` | Runs the synthetic AI Hint cases against Claude (or the reviewed hints when AI is off) |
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

## Folders

| Path | Contents |
| --- | --- |
| `server/src/protocol.ts` | Shared types: the contract between server and client |
| `server/src/routes.ts` | REST API |
| `server/src/db.ts` | All SQL. The database file is `server/data/mindally.sqlite` and is ignored by Git |
| `server/src/identity.ts` | Anonymous device identity and generated aliases |
| `server/seed/` | App content as JSON: Home header lines (`home.json`), coping strategies (`strategies.json`) and the Find Support directory (`support.json`, **re-check entries before a pilot**). Loaded into SQLite by `npm run content:seed`; a new database is filled automatically |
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
