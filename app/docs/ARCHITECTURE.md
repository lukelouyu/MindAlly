# MindAlly app: architecture (v0.1)

*Technical lead's design notes, 11 Dec 2026. Turns the prototype in `../prototype` into a real two-device app. Requirements come from [`../flow/PRD-MindAlly.md`](../../flow/PRD-MindAlly.md) and [`../flow/MindAlly-Test-Scenarios.md`](../../flow/MindAlly-Test-Scenarios.md).*

Friend Mode is implemented through two rounds, with the optional Claude integration. A lost connection ends the current room. Random Mode, reconnect grace, practice limits, reports and the debrief remain planned.

## 1. What changes from the prototype

| | Prototype | v0.1 app |
| --- | --- | --- |
| Pairing | Two fake phones on one page | Real matchmaking between any two browsers or phones |
| Session state | One JS object in the page | **Server-authoritative** state machine. Clients only render what the server says |
| Timer | Local `setInterval` | Server holds `endsAt`. Both devices show the same countdown |
| AI Hint | Two fixed lines | Claude writes a coaching tip and one editable reply that answers the partner's latest message. Falls back to reviewed lines chosen by cues in that message (space, advice, exam worry) |
| AI filter | Regex rules | Regex rules first (instant, always on), then a Claude check. Rules still run if AI is off or down |
| Data | `localStorage` | SQLite on the server. **Chat text is never written to disk** |

## 2. Stack and why

| Layer | Choice | Why this, and the alternative |
| --- | --- | --- |
| Client | **React + TypeScript + Vite**, mobile-first web app | The PRD recommends it. One codebase runs on any phone browser, so no app-store review before the pilot. *Later:* wrap as a PWA or React Native if the pilot wants push notifications. |
| Realtime | **Socket.IO** | Handles reconnects on flaky mobile networks and has rooms built in. Raw `ws` is lighter but we would rebuild both. |
| Server | **Node 24 + Express + TypeScript** (run with `tsx`) | Same language as the client, and types are shared through `server/src/protocol.ts`. |
| Database | **SQLite via Node's built-in `node:sqlite`** | Zero setup and no native build on Windows. *Later:* Postgres when more than one server instance runs. All SQL lives in `db.ts`, so swapping is contained. |
| AI | **Claude Messages API (`claude-haiku-5-5` by default)** | Structured JSON outputs give a fixed verdict or hint shape. The server falls back to local behaviour on provider errors and refusals. |
| Tests | **Vitest** | Fast and works with TypeScript and ESM without config. |

## 3. Privacy decisions

- **No names; accounts optional.** Each device gets a random token and a generated alias such as "Calm Otter", and can practise without logging in (test plan Q01). A learner may add an optional account (made-up username, scrypt-hashed password, optional school level; no real name or email) to keep progress across devices. Practice partners and moderators only ever see the alias. See the README, "Settings and optional accounts".
- **Chat lives in memory only** and is dropped when the session ends (PRD: "routine chat is deleted at session end").
- **One exception: reports.** When a learner taps Report, the last 20 messages are saved with the report so a human moderator can review it. Learners are told this on the Report sheet. Transcripts are deleted 30 days after review, or after 90 days if never reviewed (README: Reports and moderation).
- **Moderation flags** store the kind (`personal_info`, `unsupportive`, `crisis`) and source (`rule` or `ai`), never the message text.
- The safety briefing discloses that Claude can process practice messages. The server screens for common identifiers before sending the fictional scenario, role and up to three recent turns. This screening is pattern-based and can miss identifiers. Confirm provider retention terms before any real pilot.

## 4. Session state machine

```
            both agree*        both ready         timer ends          both ready        timer ends
 matched ──────────────▶ preview ─────────▶ chat(1) ─────────▶ swap ─────────▶ chat(2) ─────────▶ debrief ─▶ ended
                                              │  ▲
                                  safety pause│  │both agree
                                              ▼  │
                                             paused
  Any phase ── Decline (either seat) ──▶ ended(declined)     Disconnect > 45 s ──▶ ended(disconnected)
```
\* The safety briefing happens on the device **before** joining the queue (PRD journey and test Q02/Q06), and the server refuses a queue join without it.

- **Base points (60)** are given to both seats once, when round 1 starts, and are kept after Decline.
- **Bonus points** = partner's rating (three skills × 0–2) × 2, so 0–12. Ratings only ever add.
- **Session limits** (deck slide 15): 5 sessions per 5 hours, at most 2 of them in Friend Mode.
- **Random Mode** only pairs learners who chose the same round length (test Q04).
- **Friend Mode** room codes are 6 characters, expire after 15 minutes and fit exactly two seats (Q05, Q07).

## 5. Safety pipeline for each message

1. **Rules** (`server/src/practiceSafety.ts`) screen each candidate for common identifiers and safety and conduct signals before it can be shared.
2. **Claude check** (`server/src/practiceAI.ts`) runs when rules pass and AI is configured. It returns `allow`, `personal_info`, `cue`, `warning`, `pause` or `end`. If the API call fails or times out after five seconds, the local rules determine delivery.
3. A pause freezes both timers and holds the triggering message. Both learners must choose to continue. An apparent serious risk ends the current practice, clears the conversation and shows the sender a prompt to open Find Support. The partner sees a neutral outcome.
4. AI Hint is requested separately and is visible to the requester. The server returns a reviewed hint if Claude is unavailable. Selecting a hint puts it in the draft.

## 6. What v0.1 deliberately leaves out

- **Real prize redemption.** Points are tracked, and tiers and amounts are still open decisions for the business lead.
- **Course, Ask a counsellor and forum.** These are later phases in the proposal.
- **Horizontal scaling.** Matchmaking and live sessions are in one process's memory, which is plenty for a 20–24-person pilot.

## 7. Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | HTTP and WebSocket port in production (`npm start`). `npm run dev` always uses 8787, because Vite forwards `/api` there |
| `MINDALLY_AI` | `0` | `1` turns on Claude hints and the Claude check |
| `ANTHROPIC_API_KEY` | none | Server-side Claude API credential |
| `MINDALLY_AI_MODEL` | `claude-haiku-5-5` | Claude model ID with structured output support |
| `MINDALLY_DB` | `data/mindally.sqlite` | SQLite file path |
| `ROUND_SECONDS` | none | Overrides 5 and 10 minute rounds. Use for testing only |
| `MODERATOR_KEYS` | none | Moderators allowed into `/moderator.html`, as `Name:sha256-of-key` entries joined by commas (`npm run moderator:key`). Empty: console off |
| `FOLLOWUP_HOURS` | `168` | Hours until the one-week check-in shows. Use `0` for demos |
