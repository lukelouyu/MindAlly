# MindAlly prototype simulator

A clickable, fictional two-phone simulator for the finals pitch. It's plain HTML, CSS and JavaScript, with no build step and no network calls. It matches **Team Minder's MindAlly Presentation**: Function 1 (role-play, slides 7–9), Function 2 (resource guide, slides 10–11) and the risk mitigations (slide 15).

- **Left phone (C1):** Ari, the Listener in round 1.
- **Right phone (C2):** the partner, the Talker in round 1.
- Both phones share one mock session, so tapping Ready on both starts the chat, and so on.

## Open it

The page needs a small local web server, because browsers block some features on `file://`. From the `Hack` folder:

```powershell
python -m http.server 8765 --directory MindAlly/prototype
```

Then open <http://localhost:8765>.

| Link | What it does |
|---|---|
| `/` | Click through it yourself. While a round is running, press **T** to fast-forward the timer. |
| `/?demo=1` | Plays the scripted walkthrough of all five parts (about 78 s). |
| `/?demo=1&from=2` … `from=5` | Starts the walkthrough at a later part. |
| `/?layout=corner&demo=1` | Shows the phones only, in the bottom-left corner. |
| `/?reset=1` | Clears the saved real-world step and check-in on this browser. |

## What the demo shows

| Part | Time | Feature | Deck slide |
|---|---|---|---|
| 1 Pair up safely | 0–15 s | Random / Friend Mode, role, 5 or 10 min rounds, session limits, **safety check** before every role-play | 7–8, 15 |
| 2 Role-play with AI hints | 15–34 s | Ari's scenario (groupmate missed two meetings), **AI Hint** opening line, then "reflect before you suggest" | 8 |
| 3 Safety filter | 34–48 s | **AI filter** blocks a phone number before sending. A crisis phrase **pauses** both phones and offers national mindline 1771 and SOS 1767. A false alarm can be dismissed. | 15 |
| 4 Swap, debrief, act | 48–65 s | Role swap, private **skill ratings** (bonus points only), a shared tip, and **one voluntary real-world step** | 9 |
| 5 Find Support and follow-up | 65–78 s | **Find Support** with 24/7 lines, four simple filters, colour-coded real services and Share. Then the **1-week check-in** on Home. | 10–11 |

## Files

| File | Contents |
|---|---|
| `app.js` | Screens, session flow and the scripted demo |
| `support-data.js` | Find Support listings. Each has its official link, a source page and the date it was checked (10 Dec 2026). **Re-check before any real launch.** |
| `safety.js` | Rule-based "AI filter · mock": crisis phrases, personal details, and unsupportive Listener replies |
| `styles.css` | All styling |

## Honest limits (say these if a judge asks)

- The chat is simulated between two phones on one page. There is no server.
- The **AI Hint** and **AI filter** are pre-written or rule-based mocks. The real app would use an AI-assisted classifier, with human moderators deciding any lasting restriction.
- The 1-week check-in appears immediately for the demo. The real app would ask seven days later.
- The forum is shown as "Later". It isn't built, matching the deck ("Forum (KIV)").

## Videos (`out/`)

To re-record after editing the demo, run these from `MindAlly/prototype`. They need Microsoft Edge and ffmpeg.

```powershell
node tools/record.mjs full
```

```powershell
node tools/record.mjs corner
```

This creates one clip per part plus `MindAlly-all-parts.mp4`. Older clips named `slide7`–`slide9` come from the previous demo and no longer match the app.

Timings are in the `part1()`–`part5()` functions near the end of `app.js`. Each time is in seconds from the start of part 1.
