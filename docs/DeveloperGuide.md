# MindAlly Developer Guide

MindAlly is a TypeScript mobile web application that helps students practise supporting a friend through short, fictional two-person role-plays. It combines draft foundational lessons and a knowledge check, real-time pairing and chat, a two-stage safety filter, an optional Claude-generated **AI Hint**, private debriefs, voluntary real-world steps, practice limits and a Singapore professional-support directory. It is designed for secondary, pre-university and university students in a supervised campus pilot.

This guide explains MindAlly's components, key implementation decisions, and how to test changes. For screens, rules and worked examples, use the [User Guide](UserGuide.md). Technical terms are explained where they first appear and collected in the [Glossary](#glossary).

## Table of contents

- [Acknowledgements](#acknowledgements)
- [Setting up and getting started](#setting-up-and-getting-started)
  - [Configuration](#configuration)
- [Design](#design)
  - [Architecture](#architecture)
  - [Client component](#client-component)
  - [Realtime practice component](#realtime-practice-component)
  - [REST API component](#rest-api-component)
  - [Storage component](#storage-component)
  - [Safety and AI component](#safety-and-ai-component)
  - [Shared protocol](#shared-protocol)
  - [Source folders](#source-folders)
- [Implementation](#implementation)
  - [Identity, aliases and accounts](#identity-aliases-and-accounts)
  - [Foundational learning gate](#foundational-learning-gate)
  - [Pairing and the session state machine](#pairing-and-the-session-state-machine)
  - [Message safety pipeline](#message-safety-pipeline)
  - [AI Hint](#ai-hint)
  - [Points, rounds and streaks](#points-rounds-and-streaks)
  - [Practice limits](#practice-limits)
  - [Reports, blocks and moderation](#reports-blocks-and-moderation)
  - [Real-world step and check-in](#real-world-step-and-check-in)
  - [Account tracker](#account-tracker)
  - [Content seeding](#content-seeding)
  - [Opening animation and app icon](#opening-animation-and-app-icon)
  - [Two-learner simulator](#two-learner-simulator)
- [Documentation, testing and dev-ops](#documentation-testing-and-dev-ops)
- [Appendix A: Product scope](#product-scope)
- [Appendix B: User stories](#user-stories)
  - [Use cases](#use-cases)
- [Appendix C: Non-Functional Requirements](#non-functional-requirements)
- [Appendix D: Glossary](#glossary)
- [Appendix E: Instructions for manual testing](#instructions-for-manual-testing)

## Acknowledgements

MindAlly was built by Team Minders for Youth Impact Hack 2026 (Mental Health track). It turns the team's clickable HTML prototype (`prototype/`) into a real two-device app.

- **Libraries:** [React](https://react.dev), [Vite](https://vite.dev), [Express](https://expressjs.com), [Socket.IO](https://socket.io), [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core). SQLite access uses Node's built-in `node:sqlite`.
- **AI:** the optional AI Hint and safety check call the [Claude Messages API](https://docs.anthropic.com) with structured outputs.
- **Hint design:** the coach-then-suggest approach follows the Human-AI Collaboration for Empathy research demo (behavioral-data). Listening skills in the hint instructions and evaluation cases draw on peer-support guides from the Betsy Lehman Center and CBM Global, peer-support boundary training, and the NICRO teen peer-pressure workbook. No code, prompts or data were copied from these sources.
- **Support directory:** Singapore crisis contacts were checked on 11 December 2026 against the [Ministry of Health mental health services directory](https://www.moh.gov.sg/seeking-healthcare/find-a-facility-or-service/mental-health-services/) and [Samaritans of Singapore services](https://www.sos.org.sg/our-services/). The coping-strategy layout is inspired by mindline.sg.
- **Guide format:** this guide and the User Guide follow the CS2113 team-project documentation structure.

## Setting up and getting started

The latest release is [MindAlly v0.1](https://github.com/lukelouyu/MindAlly/releases/tag/v0.1) (tag `v0.1`). To inspect or reproduce the released code, check out that tag; `main` may contain later changes.

Install **Node.js 24** or newer (`node -v` to check) and clone the repository. All commands below run from `MindAlly/app` in PowerShell, macOS Terminal or a Linux shell. The first install needs internet access.

| Purpose | Command |
| --- | --- |
| Install exact dependencies from the lockfile | `npm ci` |
| Run server and client with live reload | `npm run dev` |
| Run server tests (Vitest, in-memory database) | `npm test` |
| Type-check server and client | `npm run typecheck` |
| Build the production client | `npm run build` |
| Run the production server (serves the built client) | `npm start` |
| Run browser tests (Playwright; builds first) | `npx playwright install chromium` once, then `npm run test:e2e` |
| Evaluate AI Hint quality on 38 synthetic cases | `npm run hint:eval` |
| Load edited JSON content into the database | `npm run content:seed` |

`npm run dev` starts the Express and Socket.IO server on port **8787** (`tsx watch`, restarting on source changes) and the Vite client on port **5173**, which forwards `/api` and `/socket.io` to 8787. Open <http://localhost:5173>. To test on a phone on the same Wi-Fi, open the **Network** address Vite prints. The database is created at `server/data/mindally.sqlite` on first start; Git ignores `server/data/`.

In VS Code or another editor, open the `MindAlly/app` folder; TypeScript settings come from each workspace's `tsconfig.json`. Restart `npm run dev` after editing `.env`, which is read only at startup.

### Configuration

Settings come from environment variables, usually in `MindAlly/app/.env`. Git ignores this file; never commit it.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | HTTP and WebSocket port for `npm start`. `npm run dev` always uses 8787. |
| `MINDALLY_DB` | `data/mindally.sqlite` | SQLite file, relative to `server/`. `:memory:` for tests. |
| `MINDALLY_AI` | `0` | `1` turns on Claude hints and the Claude safety check. |
| `ANTHROPIC_API_KEY` | none | Server-side Claude credential. Needed when `MINDALLY_AI=1`. |
| `MINDALLY_AI_MODEL` | `claude-haiku-5-5` | Claude model ID with structured-output support. |
| `MINDALLY_DEMO` | `0` | `1` runs the demo database rules and accepts demo sign-in links; the learning gate is off. |
| `MINDALLY_PILOT_USER_IDS` | empty | Comma-separated identity IDs in the pilot group, used for the admin **Pilot impact** figures. |
| `MODERATOR_KEYS` | empty | `Name:sha256` entries for `/moderator.html`. Empty: console off (404). Make one with `npm run moderator:key -- "Name"`. |
| `ADMIN_KEYS` | empty | `Name:sha256` entries for `/admin.html`. Empty: tracker off (404). Make one with `npm run admin:key -- "Name"`. |
| `SESSION_LIMITS` | on | `off` disables practice limits, with `--dev` or demo only; ignored with a warning elsewhere. |
| `ROUND_SECONDS` | none | Overrides the learner's round length. Testing and demos only. |
| `FOLLOWUP_HOURS` | `168` | Hours until the real-world step check-in is due. `0` for demos. |
| `MINDALLY_DUO_USERNAMES` | empty | Development only: accounts that `duo.html` signs in automatically. See [Two-learner simulator](#two-learner-simulator). |

<a id="design-and-implementation"></a>

## Design

### Architecture

MindAlly runs as one Node process that serves a REST API and a Socket.IO endpoint, plus a React single-page client. In development, Vite serves the client separately and proxies to the server; in production, Express serves the built client from `client/dist`.

```mermaid
flowchart LR
  subgraph Browser["Browser (phone or laptop)"]
    UI["React screens<br/>client/src/screens"]
    API["api.ts<br/>REST calls"]
    SOCK["socket.io-client<br/>practice events"]
    UI --> API
    UI --> SOCK
  end
  subgraph Server["Node server (one process)"]
    ROUTES["routes.ts<br/>Express REST API"]
    PRACTICE["practice.ts<br/>rooms, timer, state machine"]
    SAFETY["practiceSafety.ts<br/>unsafePhrases.ts<br/>local rules"]
    AI["practiceAI.ts<br/>Claude check and hints"]
    DB["db.ts<br/>all SQL"]
    ROUTES --> DB
    PRACTICE --> SAFETY
    PRACTICE --> AI
    PRACTICE --> DB
  end
  API -- "HTTPS /api" --> ROUTES
  SOCK -- "WebSocket /socket.io" --> PRACTICE
  DB --- FILE[("SQLite file<br/>server/data")]
  AI -. "optional" .-> CLAUDE(["Claude Messages API"])
```


![MindAlly architecture](images/ArchitectureDiagram.png)

[PlantUML source](diagrams/ArchitectureDiagram.puml)

The Mermaid diagram above is a quick view that GitHub draws directly; the PlantUML version is the maintained source. All diagrams are listed in the [diagram index](diagrams/README.md).

The **server is authoritative**: it owns every room, timer, phase and point. Clients send intentions (`practice:send`, `practice:ready`) and render the `practice:state` the server broadcasts back. A client can therefore never skip the safety check, extend its own timer or award itself points.

| Component | Main files | Responsibility |
| --- | --- | --- |
| Client | `client/src/App.tsx`, `screens/`, `api.ts`, `router.ts` | Render screens, call the API, hold the device token. |
| Realtime practice | `server/src/practice.ts` | Pairing, rooms, timers, phase changes, points, ratings, reports. |
| REST API | `server/src/routes.ts`, `accountAdmin.ts` | Identity, accounts, learning, content, steps, moderation, admin. |
| Storage | `server/src/db.ts`, `content.ts` | Migrations and every SQL statement; JSON content seeding. |
| Safety and AI | `practiceSafety.ts`, `unsafePhrases.ts`, `practiceAI.ts`, `supportHints.ts` | Local rules, Claude check, hints, support suggestions. |
| Shared protocol | `server/src/protocol.ts` | Types shared by server and client: the contract between them. |

Recoverable failures are shown on the screen with a retry, and never stop the server. If Claude fails or times out, practice continues with the local rules and reviewed hints. Find Support never waits for the identity to load, so help stays reachable if anything else fails.

### Client component

`main.tsx` mounts `App`, which loads the device's identity once (`GET /api/me`) and shows the screen for the current hash route. `router.ts` is a small hash router: `#/support`, `#/practice`, `#/settings`, `#/learn`, `#/about`, `#/solo`, `#/register`, `#/sign-in`; anything else shows Home. The phone's Back button works because each screen has a real URL hash.

| Screen file | Route | Purpose |
| --- | --- | --- |
| `Home.tsx` (+ `useHomeHeader.ts`) | `#/` | Living green header with pull-to-refresh, points, links, strategies, check-in card |
| `Learning.tsx`, `SoloPractice.tsx` | `#/learn`, `#/solo` | Lessons, assessment, solo scenarios |
| `Practice.tsx` + `practice/*` | `#/practice` | Learning gate, pairing, safety check, session, debrief, real-world step |
| `FindSupport.tsx` | `#/support` | Urgent bar, filter sheets, service cards |
| `Settings.tsx`, `PracticeSafetySettings.tsx`, `PracticeLimits.tsx`, `AccountForm.tsx` | `#/settings`, `#/register`, `#/sign-in` | Alias, blocks and appeals, limits, accounts |
| `About.tsx` | `#/about` | Server-provided guide |
| `Splash.tsx` | (overlay) | Opening animation |

Styles live in `prototype.css` (copied from the pitch prototype so the app matches the slides) and `app.css` (app layout and additions). There is no CSS framework. Icons are fixed SVG strings in `icons.tsx`. `api.ts` stores the device token in `localStorage` under `mindally.token`, or `mindally.token.<slot>` when the page has `?slot=` (used by the [simulator](#two-learner-simulator)).


![Client components](images/ClientClassDiagram.png)

[PlantUML source](diagrams/ClientClassDiagram.puml)

The moderator console (`moderator.html`, `src/moderator/`) and account tracker (`admin.html`, `src/admin/`) are separate Vite entry points, so the learner bundle contains none of their code.

### Realtime practice component

`attachPractice(server, db, options)` in `practice.ts` attaches Socket.IO to the HTTP server. Each socket authenticates with the device token in its handshake. A learner can be in at most one room (`occupied` map); a second tab gets **This identity already has a practice room**.

| Client → server event | Purpose |
| --- | --- |
| `practice:find` / `practice:create` / `practice:join` | Random search, Friend room, join by code (each requires `agreed: true` from the safety check) |
| `practice:cancel` | Leave the queue or room before pairing |
| `practice:ready` | Ready for the scenario, or for Round 2 after the swap |
| `practice:send` | Send a chat message (goes through the [safety pipeline](#message-safety-pipeline)) |
| `practice:hint` | Ask for an [AI Hint](#ai-hint) (private to the requester) |
| `practice:acknowledge` | Continue after a pause (both seats must) |
| `practice:decline` | End the practice for both |
| `practice:rate` | Debrief stars for the partner |
| `practice:report`, `practice:block-partner` | Report with transcript; block this partner |


![Practice room model](images/PracticeRoomClassDiagram.png)

[PlantUML source](diagrams/PracticeRoomClassDiagram.puml)

The server answers each event with an acknowledgement (`{ ok, error? }`) and broadcasts `practice:state` to both seats after every change. `practice:settings` tells the client whether AI is on.

### REST API component

`apiRouter(db, options)` in `routes.ts` builds the Express router mounted at `/api`. JSON bodies are limited to 10 KB. Every route validates its input and answers errors as `{ error, message }`.

| Group | Routes |
| --- | --- |
| Identity | `POST /identity`, `GET /me`, `POST /me/alias` |
| Accounts | `POST /account`, `POST /account/sign-in`, `PATCH /account`, `POST /account/password`, `POST /account/sign-out` |
| Learning | `GET /learning`, `POST /learning/lesson`, `POST /learning/assessment`, `GET/POST /measurement` |
| Practice safety | `GET /practice-blocks`, `DELETE /practice-blocks/:id`, `GET/POST /conduct-appeal` |
| Content (public) | `GET /support`, `GET /strategies`, `GET /home`, `GET /about`, `GET /health` |
| Real-world step | `GET /action`, `POST /action`, `POST /action/check-in` |
| Moderation (`X-Moderator-Key`) | `GET /moderation/reports`, `GET /moderation/reports/:id`, `POST /moderation/reports/:id/review` |
| Admin (`X-Admin-Key`) | `/admin/accounts…`, `/admin/audit`, `/admin/impact` (see `accountAdmin.ts`) |
| Development only | `GET /dev/duo`, `POST /dev/duo/:slot` |

Learner routes use `Authorization: Bearer <token>`. Account and admin answers carry `Cache-Control: no-store`.

### Storage component

`db.ts` holds every SQL statement, so swapping SQLite for Postgres later is contained in one file. `openDb(path)` opens the file (WAL mode) and runs **migrations**: an ordered array of SQL scripts. SQLite's `PRAGMA user_version` records how many have run, and `openDb` runs only the rest, each in a transaction.

| Migration | Adds |
| --- | --- |
| 1–2 | `users` (token hash, alias, points), `rounds_done` |
| 3 | `reports` |
| 4 | `completed_rounds` (durable round records; no chat text) |
| 5 | Content tables: strategies, support services, crisis lines, text |
| 6 | `session_starts` (practice limits) |
| 7 | `real_world_steps` |
| 8 | Report review and retention columns |
| 9 | `accounts`, `device_tokens` |
| 10 | Account lock, temporary-password flag, last sign-in; `account_audit` |
| 11 | `learning_progress`, `practice_restrictions` |
| 12 | `practice_measurement`, `practice_blocks`, `conduct_appeals` |
| 13 | Repair: recreates `practice_restrictions` and `conduct_appeals` if missing |

> **Rule: never edit a migration that has shipped; add a new one at the end.** Migration 13 exists because tables were added to migrations 11 and 12 after some databases had already run them. Those databases never got the tables, and the server crashed on the first practice. `db.test.ts` recreates that state and checks the repair.

Chat text is never written to disk, except the last 20 messages of a reported practice.

### Safety and AI component

| File | Responsibility |
| --- | --- |
| `practiceSafety.ts` | Built-in rules (contact details, swearing, first-person risk), the combined `reviewPracticeText` verdict, and reviewed fallback hints |
| `unsafePhrases.ts` + `safety/unsafe-phrases.md` | Editable Markdown phrase list: each group sets its action (end, pause, warning, cue) and the note the sender sees. Re-read on change, without a restart. |
| `practiceAI.ts` | `createPracticeAI`: the Claude check (`allow`, `personal_info`, `cue`, `warning`, `pause`, `end`) and hint generation, with a 5-second timeout and structured JSON output |
| `supportHints.ts` | Detects support questions and picks up to two Find Support entries that fit what was said |


![Server modules](images/ServerClassDiagram.png)

[PlantUML source](diagrams/ServerClassDiagram.puml)

### Shared protocol

`server/src/protocol.ts` defines every type that crosses the wire: `Me`, `SessionAllowance`, `PracticeState`, `PracticePhase`, `LearningStatus`, request bodies and the Socket.IO event maps. Both workspaces import it, so a renamed field breaks the type-check on both sides instead of failing at runtime.

### Source folders

| Path | Contents |
| --- | --- |
| `app/server/src/` | Server source (above) |
| `app/server/test/` | Vitest suites, one per feature |
| `app/server/scripts/` | Demo, load test, hint evaluation, key generation, test partner, limits reset |
| `app/server/seed/` | JSON content: `support.json`, `strategies.json`, `home.json`, `about.json` |
| `app/server/safety/unsafe-phrases.md` | Editable unsafe-phrase list |
| `app/client/src/` | React client; `screens/` has one file per screen |
| `app/client/public/` | App icons, `manifest.webmanifest`, illustrations |
| `app/tests/` | Playwright browser tests |
| `app/docs/` | Architecture notes and progress log |
| `docs/` | This guide and the User Guide |
| `prototype/`, `flow/` | Pitch prototype; PRD, test scenarios, screen map, backlog |

## Implementation

### Identity, aliases and accounts

**Anonymous identity.** On first load, the client calls `POST /api/identity`. `createIdentity` generates a 32-byte random token and an alias from fixed word lists (`generateAlias`, for example "Warm Koala"), and stores only the token's **SHA-256 hash**. A database leak therefore exposes no usable tokens. `POST /api/me/alias` picks another generated alias; aliases are never typed, so a real name cannot reach a chat this way.

**Optional accounts** (`account.ts`, migration 9). `POST /api/account` links a username and password to the device's existing identity, so points carry over without copying. Passwords are hashed with **scrypt** (`N = 2^15`) and a random salt. Sign-in issues a new device token, stored hashed in `device_tokens`; `findUserByToken` accepts either table.


![Signing in](images/SignInSequence.png)

[PlantUML source](diagrams/SignInSequence.puml)

Design decisions:
- *No email, no real name.* Many learners are under 18 and the PDPA applies. The cost is no self-service password reset; admins can set a temporary password instead.
- *Constant-time-ish refusal.* An unknown username is verified against a dummy hash, so it takes as long as a wrong password and returns the same message.
- *Lockout.* `SignInThrottle` locks a username for 15 minutes after 5 failures. It is in memory: it resets on restart and is not shared between servers. A shared store is needed before scaling out.

### Foundational learning gate

`learningContent.ts` holds five lessons and five assessment questions under `LEARNING_VERSION = 1`. The API never sends the answer key. `completeLesson` sets one bit per lesson in `learning_progress.lessons` (all five done = `31`). `assessLearning` accepts a submission only when every lesson is done and the safety agreement is ticked, and passes at `ceil(5 × 0.8) = 4` correct answers. `passed` uses `MAX(passed, …)`, so a later lower score never revokes a pass.

`practiceEligibility` gates `practice:find`, `create`, `join` and the moment practice starts. Outside demo mode, a learner who has not passed is refused. (Organiser approval was removed on 11 December 2026: passing the lessons and the assessment is enough.) The client shows the same rule as the **Get ready to practise** tracker in `Practice.tsx` (`PracticeGate`), whose button follows progress: *Start learning*, *Continue lessons*, *Take the assessment*.

Change `LEARNING_VERSION` whenever the assessed content changes; progress is keyed by version, so learners re-qualify on the new material.

### Pairing and the session state machine

```mermaid
stateDiagram-v2
  [*] --> waiting: find / create (after safety check)
  waiting --> preview: partner joins
  preview --> chat1: both Ready
  chat1 --> swap: timer ends
  swap --> chat2: both Ready
  chat2 --> debrief: timer ends
  chat1 --> paused: pause verdict
  chat2 --> paused: pause verdict
  paused --> chat1: both continue
  paused --> chat2: both continue
  waiting --> ended: cancel or 15-minute idle
  preview --> ended: Decline / disconnect
  chat1 --> ended: Decline / end verdict / disconnect
  chat2 --> ended: Decline / end verdict / disconnect
  debrief --> [*]
  ended --> [*]
```


![Session state machine](images/SessionStateDiagram.png)

[PlantUML source](diagrams/SessionStateDiagram.puml)

![Starting a Friend Mode practice](images/StartPracticeSequence.png)

[PlantUML source](diagrams/StartPracticeSequence.puml)

`PracticePhase` on the wire is `waiting | preview | chat | swap | paused | ended`; the round number separates Round 1 from Round 2.

- **Random Mode** pairs two searching learners only when their round lengths match (5–10 whole minutes, `MIN_MINUTES`/`MAX_MINUTES`), and never two learners who have blocked each other.
- **Friend Mode** room codes are 6 characters from an alphabet without look-alikes (`0/O`, `1/I` removed), expire after 15 minutes idle and hold exactly two seats.
- **Scenario.** Both seats get the same live scenario (`liveScenarios.ts`: *Missed project meetings*, *Waiting for exam results*, *Feeling left out*), chosen from the host's completed rounds.
- **Timer.** The server stores `endsAt` and broadcasts the remaining time; both devices show the same countdown, and a slow client cannot extend it.
- **Disconnect.** A socket `disconnect` ends the room at once with `disconnected`. Leaving the screen closes the socket, which counts as Decline.

### Message safety pipeline

```mermaid
sequenceDiagram
  participant S as Sender client
  participant P as practice.ts
  participant R as Local rules
  participant C as Claude (optional)
  participant T as Partner client
  S->>P: practice:send(text)
  P->>R: reviewPracticeText(text, role)
  alt rule hit (personal info, unsafe phrase, risk)
    R-->>P: category + note
    P-->>S: held / pause / end (note to sender only)
  else rules pass and AI on
    P->>C: scenario, role, last 3 turns, candidate
    C-->>P: allow | personal_info | cue | warning | pause | end
    Note over P,C: timeout 5 s or error → local verdict (allow)
    P-->>T: practice:state with the message (if allowed)
  end
```


![Sending a message](images/SendMessageSequence.png)

[PlantUML source](diagrams/SendMessageSequence.puml)

1. **Local rules** run first, always, and instantly: contact details, swearing, first-person risk statements and the Markdown phrase list. A rule hit never reaches Claude, so personal details are not sent to the provider.
2. **Claude check** runs only if rules pass and AI is configured.
3. **Pause** freezes the timer for both and holds the message; only the sender sees the private prompt. Both must `practice:acknowledge` to resume.
4. **End** (serious risk) clears the conversation, shows the sender Find Support and the partner a neutral message. Base points are kept.
5. **Severe conduct** (exact listed phrase) ends the practice and writes `practice_restrictions.until_ms = now + 1 hour`, plus an automatic moderator record without the text.

Moderation flags store the kind and source (`rule` or `ai`), never the message.

### AI Hint

`practice:hint` returns a hint only to the requester. With AI on, `practiceAI.ts` sends Claude the fictional scenario, the requester's role, the last three turns and, for a support question, up to two `supportOptions` from `supportHints.ts`. Structured output fixes the shape: `{ coaching, suggestion, skill }`.

The approach follows the Human-AI Collaboration for Empathy research: **coach one move, suggest one editable reply** grounded in the partner's latest message, and leave the human in control (**Use hint** only fills the draft). Rules in the instructions, each checked by evaluation cases:
- acknowledge a worry without guessing the outcome (an exam: *not* "I'm sure you passed");
- accept a request for space without pressing to talk;
- give one small idea only when asked for advice;
- name only the provided support entries, never another service, number or link.


![Asking for an AI Hint](images/AiHintSequence.png)

[PlantUML source](diagrams/AiHintSequence.puml)

If Claude is off, times out or refuses, `reviewedHint` picks a reviewed line by cues in the latest message (space, advice, exam worry, support). The hint card shows which source was used.

`npm run hint:eval` runs 38 synthetic conversations in `server/scripts/hintCases.ts` against Claude (or reviewed hints) and prints each suggestion, its source and any rule violations. The same cases run in `npm test` with Claude mocked.

### Points, rounds and streaks

- **Base points (60)** go to both seats once, when Round 1 starts, inside the same transaction that records `session_starts` (`startPracticeSession`). They are kept after Decline.
- **Rating bonus** = partner's debrief stars × 2 (`addRatingBonus`, at most 10 per practice). Ratings only add.
- **Rounds done**: a row in `completed_rounds` (`UNIQUE (session_id, round)`) only when a round's timer runs out. Decline, end and disconnect do not count.
- **Streak** (`streak.ts`): consecutive Singapore-time days with at least one completed round.

### Practice limits

`SESSION_LIMITS = { windowMs: 5 h, sessions: 5, friend: 2 }`. `sessionUsage` counts `session_starts` in the rolling window and returns the oldest start overall (`oldestAt`) and for Friend Mode (`oldestFriendAt`). `sessionLimitProblem` returns the refusal message, which Pairing shows only when a limit actually blocks a session.

`GET /api/me` includes `sessions: SessionAllowance` with `resetsAt` and `friendResetsAt` (oldest start + window). `PracticeLimits.tsx` renders the Settings card: a bar of sessions left per limit and its own countdown, worded "Resets: 4 hours 12 minutes left" and refreshed every 30 seconds. Usage appears only in Settings.

For testers, `SESSION_LIMITS=off` (dev or demo only) or `npm run limits:reset [-- "Alias"]` clears session history and keeps points.

### Reports, blocks and moderation

`practice:report` saves the reason, both aliases and the last 20 messages. Moderators (`MODERATOR_KEYS`, `X-Moderator-Key`) list open reports, read one and record exactly one outcome from a fixed list. A second review is refused, so decisions are never overwritten. `startReportRetention` runs at startup and hourly: transcripts are deleted 30 days after review, or 90 days after the report if unreviewed; the rest of the row is kept.

`practice:block-partner` stores a pair in `practice_blocks`; Random Mode never pairs blocked learners. Learners undo blocks in Settings. A severe-conduct hold can be appealed once through `POST /conduct-appeal`, which queues a review; the hold still expires on its own timer.

### Real-world step and check-in

After the debrief, `POST /api/action` saves one fixed step ID (`check_in`, `invite`, `share_support`): no free text, one open step per learner. `GET /api/action` reports when the check-in is due (`FOLLOWUP_HOURS`, default 168). The answer is one of `did_it`, `tried`, `no_chance`, `skipped`.

### Account tracker

`accountAdmin.ts` mounts `/api/admin` behind `ADMIN_KEYS`, kept separate from moderator keys. Admins search accounts, correct a username or school level, set a server-generated temporary password (shown once; forces a change; signs out every device), lock or unlock (lock signs out every device; sign-in refuses with 403 only after a correct password), or delete an account. Every change writes `account_audit` with the admin, time, identity and changed field names, never values or passwords. **Pilot impact** returns paired-score averages for `MINDALLY_PILOT_USER_IDS`, suppressed for groups under 10.

### Content seeding

Support services, crisis lines, strategies, Home lines and the About guide are JSON in `server/seed/`. `readSeedFiles` validates them (for example, strategy minutes must be whole numbers from 1 to 60), and `seedContent` writes them into the database. A new database is seeded automatically (`ensureContent`); after editing JSON, run `npm run content:seed`. The client holds no content text.

### Opening animation and app icon

`Splash.tsx` overlays the first screen once per page load. The intro (1300 ms) draws the heart outline with `stroke-dashoffset` on `pathLength="1"`, ticks the check and fades in the name. The retract (800 ms, Web Animations API) then measures `.home-head` with `getBoundingClientRect` and shrinks `.splash-bg` to exactly that height, curving its bottom edge to Home's 34 px dome. Finally it fades over the identical real header. `.splash-bg` shares the header's texture rules, so the hand-off has no visible seam.

Design decisions:
- It is skipped when the app opens on Find Support, so help is never delayed.
- A tap skips it; reduced motion gets a 600 ms fade.
- `onDone` is held in a ref so App re-renders never restart it.

The icon master is `client/public/icon.svg`. PNGs (180, 192, 512, maskable 512) are rendered with headless Chrome and resized with Pillow; `manifest.webmanifest` sets the green theme and background so Android's launch screen flows into the animation.

### Two-learner simulator

`client/duo.html` (development only, not in the build) shows two app iframes, `?slot=a` and `?slot=b`, each with its own token key, so one browser can play both learners. With `--dev` and `MINDALLY_DUO_USERNAMES=userA,userB`, the page calls `GET /api/dev/duo` and, for any phone not already signed in as its account, `POST /api/dev/duo/:slot` to get a device token. These routes do not exist otherwise (404), and the server prints a startup warning while they are on. **Never set the variable on a server others can reach**: anyone who opens the page could sign in as those accounts.

`npm run partner` is a scripted test partner for practising alone.

## Documentation, testing and dev-ops

### Documentation

- `docs/UserGuide.md` and `docs/DeveloperGuide.md`: these guides.
- `docs/diagrams/*.puml`: PlantUML sources (architecture, class, state and sequence diagrams), rendered to `docs/images/*.png`. See the [diagram index](diagrams/README.md) for how to render them. A few quick views are also Mermaid code blocks, which GitHub draws directly.
- **Code comments:** every exported function, type and constant has a TSDoc comment (`/** … */` with `@param`, `@returns`, `@throws` where useful), TypeScript's equivalent of JavaDoc. Each source file starts with a header comment saying what it is for.
- `app/README.md`: run instructions and operator procedures. `app/docs/ARCHITECTURE.md`: original design notes. `app/docs/demo-progress.md`: dated progress and handover log.

### Automated testing

| Suite | Command | Covers |
| --- | --- | --- |
| Server unit and integration | `npm test` | 21 Vitest files, 231 tests (12 December 2026): API, accounts, admin, learning gate, practice over real sockets, safety rules, phrase list, hints (Claude mocked), limits, rounds, streaks, migrations, simulator sign-in |
| Type-check | `npm run typecheck` | Server and client against the shared protocol |
| Browser | `npm run test:e2e` | Playwright on a 390 × 844 viewport with reduced motion and an in-memory database: learning flow, retry, saved progress, the practice gate, public support access, axe accessibility checks |
| Hint quality | `npm run hint:eval` | 38 synthetic conversations, live Claude or reviewed hints |
| Load | `npm run demo:load` | 100 demo users, 50 simultaneous Friend Mode rooms through both rounds |

Tests use `openDb(':memory:')` and real Socket.IO clients on a random port, so they exercise the same code path as production without touching `server/data/`.

### Defensive programming

- Every route and socket event validates its input type, range and phase before acting, and answers a typed error.
- Points, round records and session starts change inside SQL transactions with `UNIQUE` constraints, so a repeated event cannot double-count.
- Secrets (tokens, keys, passwords) are stored only as hashes; logs never print them.
- The client never trusts its own state for anything the server decides.

### Coding conventions

The code follows the CS2113 / SE-EDU coding-standard principles, adapted to TypeScript:

- **Doc comments.** Every exported function, type and constant has a TSDoc comment (`/** … */`), TypeScript's equivalent of JavaDoc. The first sentence says what it does; `@param`, `@returns` and `@throws` are added where they are not obvious from the types.
- **File headers.** Each source file starts with a comment saying what it is for and, where useful, why it is designed that way.
- **Names.** `camelCase` for functions and variables, `PascalCase` for types and React components, `UPPER_SNAKE_CASE` for constants. Booleans read as questions (`canPair`, `isPracticeRestricted`).
- **No magic numbers.** Rules shared by server and client live once in `protocol.ts`, for example `BASE_POINTS`, `CONDUCT_HOLD_MS`, `MIN_MINUTES` and `MAX_MINUTES`.
- **One place per concern.** All SQL is in `db.ts`; all wire types are in `protocol.ts`; each screen is one file in `client/src/screens/`.
- **Schema changes** are new migrations at the end of the list, never edits to shipped ones.

### Releases and checks

Releases are lightweight Git tags (`v0.1`) with a GitHub Release page. There is no CI workflow yet. Before pushing, run `npm run typecheck`, `npm test` and `npm run build`. Keep `.env`, `server/data/` and any logins file out of Git (all are ignored).

<a id="product-scope"></a>

## Appendix A: Product scope

### Target users and value proposition

| Aspect | Description |
| --- | --- |
| Target users | Secondary, pre-university and university students (around 13 to 25) who want to support friends but feel unsure what to say, in a supervised campus pilot. |
| Value proposition | Safe, short, fictional rehearsal with a real peer, private feedback and an AI coach, bridging to real-world action and professional support, without collecting real names. |

### Current boundaries

The current build supports anonymous and optional-account identities; foundational learning with a knowledge check; Random and Friend Mode live practice with timers, swap, AI Hint, safety pauses and ends; private debriefs, points, streaks and limits; reports, blocks, appeals and moderator review; real-world steps with a 7-day check-in; Find Support; coping strategies; and an admin account tracker.

Not implemented: the community forum (preview only), Ask a counsellor, prize redemption, password reset by email, push notifications, horizontal scaling (rooms live in one process's memory) and professional sign-off of the draft lessons.

### Team contributions

| Member (discipline) | Area |
| --- | --- |
| Computer Engineering | App architecture, pairing modes, scenario preview, role swap, safety controls, AI Hint, the model graph |
| Business · Property | Trial budget, prize funding, campus host and post-pilot ownership |
| Nursing | Safety briefing, scenario cards, coaching language, moderation levels, Find Support handoff |
| Biomedical Science | Interview summary, usability cases and 0–6 scoring, one-week check-in |

<a id="user-stories"></a>

## Appendix B: User stories

| ID | Priority | As a/an … | I can … | So that … | Status |
| --- | --- | --- | --- | --- | --- |
| US01 | Must-Have | student | practise a supportive conversation with another learner | I feel ready to help a real friend | Implemented |
| US02 | Must-Have | student | stay anonymous with a generated alias | I can practise without revealing who I am | Implemented |
| US03 | Must-Have | student | agree to clear practice rules before starting | both of us know it is fictional and safe | Implemented |
| US04 | Must-Have | student | stop the practice at any time | I never feel trapped | Implemented (Decline) |
| US05 | Must-Have | student | reach professional support from every screen | help is one tap away | Implemented |
| US06 | Must-Have | student | learn the basics before live practice | I don't hurt my partner by mistake | Implemented |
| US07 | Must-Have | organiser | have personal details held before they are shared | learners' privacy is protected | Implemented |
| US08 | Must-Have | organiser | have messages suggesting risk pause or end the practice | distress is not ignored | Implemented |
| US09 | Should-Have | Listener | get a hint answering what my partner just said | I learn what to say when stuck | Implemented |
| US10 | Should-Have | student | experience both roles | I understand how support feels from each side | Implemented (swap) |
| US11 | Should-Have | student | rate my partner privately | good listeners are recognised without pressure | Implemented |
| US12 | Should-Have | student | report or block a partner | I can stay safe from misuse | Implemented |
| US13 | Should-Have | moderator | review reports and record one outcome | concerns are handled consistently | Implemented |
| US14 | Should-Have | student | choose one real-world step and check in later | practice turns into action | Implemented |
| US15 | Should-Have | student | see how many sessions I have left and when they reset | I can plan my practice | Implemented |
| US16 | Should-Have | student | keep my progress on another device | I don't lose my points | Implemented (accounts) |
| US17 | Nice-to-Have | admin | correct or delete an account with an audit log | data stays accurate and requests are honoured | Implemented |
| US18 | Nice-to-Have | student | try untimed solo scenarios | I can warm up alone | Implemented |
| US19 | Nice-to-Have | student | discuss with others in a forum | I can learn from peers | Not implemented (preview) |
| US20 | Nice-to-Have | student | ask a counsellor a question | I get expert guidance | Not implemented |

### Use cases

**UC01: Complete a live practice (Friend Mode).** *Actors:* Learner A, Learner B, system.

1. A opens **Let's practise**, chooses Friend Mode, Listener and 5 minutes, then creates a room.
2. A agrees to the safety check; the system creates a 6-character code.
3. B chooses Friend Mode, enters the code and agrees to the safety check.
4. Both see the scenario and tap **Ready**; the system awards 60 base points each and starts Round 1.
5. They chat until the timer ends; the system records Round 1 and shows the swap.
6. Both tap **Ready**; Round 2 runs and ends.
7. Each rates the other privately; the system adds the rating bonus.

*Extensions:* 4a. Either declines: the practice ends and base points are kept. 5a. A message hits a pause rule: the timer stops until both continue. 5b. A message suggests serious risk: the practice ends and the sender sees Find Support.

**UC02: Reach support during practice.** 1. Learner taps **Find Support**. 2. The system opens it as a sheet over the chat. 3. Learner taps **Get urgent help** or a service card. *Guarantee:* the sheet never waits for the identity or practice state.

<a id="non-functional-requirements"></a>

## Appendix C: Non-Functional Requirements

1. **Privacy.** No real name, email, phone number or school name is collected. Chat text is not stored, except the last 20 messages of a reported practice, deleted within 30 to 90 days.
2. **Safety availability.** Find Support loads without an identity and is reachable from every practice screen.
3. **Resilience.** If Claude fails or exceeds 5 seconds, practice continues with local rules and reviewed hints.
4. **Capacity.** One server handles at least 50 simultaneous two-learner rooms (`npm run demo:load`).
5. **Platform.** Works in current mobile Chrome and Safari at 375 px width and up, without installation.
6. **Accessibility.** Screens pass the axe checks in the Playwright suite; animations respect reduced motion.
7. **Security.** Tokens, keys and passwords are stored only as hashes; staff pages answer 404 until configured.
8. **Portability.** Runs on Windows, macOS and Linux with Node 24; SQLite needs no separate install.

<a id="glossary"></a>

## Appendix D: Glossary

| Term | Meaning |
| --- | --- |
| Alias | A generated display name, such as "Warm Koala". The only name partners and moderators see. |
| Device token | A random secret saved in the browser that identifies the learner; the server stores only its hash. |
| Listener / Talker | The two practice roles: the Listener supports; the Talker plays someone who is struggling. |
| Round | One timed chat in one pair of roles. A practice has two rounds, swapping roles between them. |
| Session | One practice from Round 1 start to the end; counted for limits when Round 1 starts. |
| Random Mode / Friend Mode | Pairing with any searching learner of the same round length / with someone who has your room code. |
| AI Hint | A private coaching tip plus one editable suggested reply. |
| Reviewed hint | A pre-written hint used when Claude is off or unavailable. |
| Pause / End | Safety outcomes: pause freezes the timer until both continue; end closes the practice. |
| Practice hold | A one-hour block on starting live practice after a severe-conduct end. |
| Migration | A numbered database change that runs once; tracked by `user_version`. |
| Server-authoritative | The server, not the client, decides state, time and points. |
| Seed | JSON content loaded into the database. |
| PDPA | Singapore's Personal Data Protection Act. |
| Structured output | A Claude response constrained to a fixed JSON shape. |

<a id="instructions-for-manual-testing"></a>

## Appendix E: Instructions for manual testing

> These steps use fictional input only. Use a test database (`MINDALLY_DB=data/test.sqlite`) so your normal data is untouched.

### Launch

1. Run `npm run dev` in `app/`. Expected: the server prints `MindAlly server on http://localhost:8787`, and Vite prints `Local: http://localhost:5173/`.
2. Open <http://localhost:5173>. Expected: the opening animation plays, then Home greets you with a generated alias.
3. Reload with `#/support` in the address. Expected: no animation; Find Support shows **Get urgent help** first.

### Learning gate

1. On a new identity, tap **Let's practise**. Expected: **Get ready to practise** with Lessons as **NEXT** and `0 of 5 done`.
2. Complete the lessons, answering one question wrong once. Expected: a hint; the lesson completes only on the right answer.
3. Take the assessment with 3 correct answers. Expected: not passed; retry allowed. Retry with 5. Expected: passed; **Let's practise** opens Pairing.

### Live practice with two learners

1. Open <http://localhost:5173/duo.html> (widen the window to see both phones).
2. Learner A: Friend Mode → create a room → agree. Learner B: Friend Mode → enter the code → agree. Expected: both see the same scenario.
3. Both tap **Ready**. Expected: timer starts; both show `Round 1 of 2` and the same countdown; both gain 60 base points.
4. A sends `my number is 9123 4567`. Expected: held; only A sees the note; B sees nothing.
5. A taps **Get a hint**. Expected: a coaching tip and one reply on A only; **Use hint** fills A's draft without sending.
6. B taps **Decline**. Expected: both see the practice end; base points kept; no round counted.

### Practice limits

1. In **Settings → Practice limits** on a fresh learner. Expected: `5 of 5 left`, `2 of 2 left`, `Resets: 5 hours after your first session`.
2. Start one Friend Mode practice (reach Round 1), then return to Settings. Expected: `4 of 5 left`, `1 of 2 left`, each with `Resets: 4 hours 59 minutes left` or similar.
3. Run `npm run limits:reset`. Expected: counts return to full; points unchanged.

### Accounts

1. Settings → **Create account** with username `test_learner` and a valid password. Expected: same alias and points.
2. In a private window, **Sign in** with it. Expected: the same alias and points.
3. Enter a wrong password 5 times. Expected: sign-in for that username is refused for 15 minutes.

### Staff pages

1. Open `/moderator.html` with no `MODERATOR_KEYS`. Expected: the API answers 404.
2. Run `npm run moderator:key -- "Test Mod"`, add the line to `.env`, restart, sign in with the key. Expected: open reports list.
3. Report a practice from the simulator, then review it once. Expected: a second review is refused.

### Database repair

1. Stop the server. Copy an old database whose `user_version` is 12 but lacks `practice_restrictions`, then start the server. Expected: it starts, and `practice:find` no longer crashes (migration 13 recreates the table).
