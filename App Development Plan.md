# MindAlly app: development plan for the finals

> **Status (10 Dec 2026, evening):** P1 and P2 are built and tested in the browser. The demo runs 78 s with no console errors. Stills are in `prototype/out/screens/` and videos in `prototype/out/full/`. Corner and green-screen videos were not re-recorded.

*Original plan below. It is aligned with **Team Minder's MindAlly Presentation** (17 slides, latest). Slide deadline: 11 Dec 2026, 6 pm. Finals: 12 Dec 2026.*

## 1. What the deck promises vs what the prototype does

The prototype is in `MindAlly/prototype`. It is a two-phone simulator in plain HTML, CSS and JS with no build step.

| Deck slide | Promise | Prototype today | Gap |
| --- | --- | --- | --- |
| 6 Solution | Functions ranked: **1 Role-play**, **2 Resource guide**, **3 Forum (KIV)** | Home has Let's practise, Find Support, Points | Forum: none, which is fine because it is KIV |
| 7 Function 1 | Random / Friend Mode, invite or room code | Toggle works. Room code does nothing. | Small |
| 8 Function 1 | Shared fictional scenario and role preview, AI Hint, timer, role swap | Works, but the scenario is "classmate struggling with school". The slide shows the groupmate who missed two meetings. | Scenario text and hint differ from the slide |
| 9 Function 1 | Rate **observable skills**, write what worked or one thing to try; **ratings from the other user count toward points**; follow-up "Did a suitable opportunity arise?" | Stars ask "How supported / How did you do". No follow-up. | **Medium** |
| 10–11 Function 2 | **Resource guide simpler than mindline.sg**: filter by **schooling/working status**, **location**, **institution (school/company)**, **paid/unpaid**; types **healthcare professionals**, **student supporters**, **mental health support circles**; "where to find support at a glance" | 4 generic rows in a pop-up, no filters, no real services | **Large: the second-priority function is not built** |
| 15 Risks | **Session limits**: 5 sessions per 5-hour window, at most 2 in Friend Mode | None | Medium |
| 15 Risks | **AI filter checks messages before sending**. It blocks inappropriate Listener replies or sensitive personal info from the Talker and asks the user to revise. | None | **Large** |
| 15 Risks | **Crisis detection**: pauses role-play, gives an empathetic response, directs to **national mindline 1771**, and lets the user dismiss a false alarm and resume | None | **Large** |
| 6, 9 Points | Rewards for consistent practice | Points screen works, but it says users can "qualify as a peer supporter for someone in distress" | **Not in deck or proposal, and risky. Remove.** |
| 12 | Online courses and in-person workshops | Not in app | Later phase, no build needed |

## 2. What I will build

### P1: must have before the slide deadline (about 9–10 h)

**A. Function 1, role-play (matching slides 7–9)**
1. **Scenario and hint match the deck.** Use Ari's groupmate who missed two meetings, and the slide 8 hint "Reflect before you suggest: 'It sounds like keeping up has been hard.'"
2. **Skill-based debrief (slide 9).** Rate your partner on three observable skills: empathic listening, respecting their choice and suggesting a next step. Add "What would you do differently next time?", keep "Ratings never deduct points", and show that the partner's ratings add your bonus points.
3. **Real-world action and follow-up.** At the end of the debrief, pick one voluntary action for this week. A **follow-up card** then appears on Home ("Did a suitable opportunity arise? Yes, I checked in / Not yet / Skip"). For the demo it opens instantly. Saved on the device only.
4. **Short safety briefing** before the scenario: keep it fictional, share no real names or details, and Decline anytime. This is in the submitted proposal.

**B. Function 2, resource guide (slides 10–11): a full screen, not a pop-up**
5. **Crisis strip pinned at the top**: national mindline 1771 and SOS 1767, each verified.
6. **Four simple filters as chips**: I am a… (secondary / JC / poly / university / ITE / working adult), area (North / South / East / West / Central / Online), cost (free / paid), and my school or company where it applies.
7. **Colour-coded type tags** answering slide 10's "lack of colour coding": 🟢 student supporters, 🔵 healthcare professionals, 🟣 support circles, 🔴 urgent help.
8. **About 10–14 real Singapore services.** Each card shows who it is for, cost and how to reach it, and links to the provider's official page. **I will check each one on its official site** and keep the source URL and check date in a separate `support-data.js`. Anything I can't verify stays out.
9. **"Share with a friend"** copies the official link, which supports the judges' "digital → real-world" point.

**C. Safety (slide 15)**
10. **Pre-send message filter**, labelled "AI filter · mock". It blocks and asks the user to revise:
    - personal details from either role (phone numbers, emails, NRIC-like IDs, "my name is…", school or company names)
    - unsupportive Listener replies (e.g. "just get over it", "stop overreacting")
    - In the pitch, say it will be AI-assisted in the real app. The prototype uses clear rules, so the demo is honest and predictable.
11. **Crisis detection pause.** Phrases suggesting genuine self-harm intent pause the round on both phones. An empathetic message appears with mindline 1771, SOS 1767 and Find Support, plus "This was part of the role-play, resume" and Decline.
12. **Session limits.** A small "Sessions this window: 2 / 5 · Friend Mode 1 / 2" counter on the pairing screen. A sixth attempt shows a friendly limit message.

**D. Consistency**
13. **Remove the peer-supporter certification line.** Replace it with practice progress.

### P2: if time allows (about 3 h)

14. A working **5 / 10 minute** selector, and a **Friend Mode room code** (shows a code, and the partner enters it).
15. **Forum (KIV)**: a Home tile that opens a "Coming later" sheet with the slide 11 purpose. It is honest that the forum isn't built.
16. **Update the scripted demo** (`?demo=1`) to show the briefing, the filter catching a message, the debrief with action, and the resource guide. It should fit about 75 s.
17. **Fresh screenshots** of each new screen to replace slides 6–9 and add a slide 10 or 11 image. Videos can be re-recorded with `tools/record.mjs` if you want them (needs Edge and ffmpeg).

### Not now
- A real multi-device backend, accounts, a real AI model, and the forum. These are listed as later phases in the deck timeline (slide 14, "Add more features" in months 7–12).

## 3. How I will build it

- **Same stack.** New screens go into the existing `VIEWS` / `ACT` pattern in `app.js`, with styles in `styles.css`.
- **New files.** `support-data.js` holds the directory, with a source URL and check date per entry. `safety.js` holds the filter and crisis rules, so they are easy to review.
- **Privacy.** No network calls, no personal data, and localStorage only. It works offline at NUS COM1.

## 4. How I will check it

- Run at `localhost:8765` in the browser preview.
- Click through:
  - pairing → briefing → scenario → round 1
  - filter blocks a phone number
  - crisis pause → resume
  - swap → round 2 → debrief → action
  - follow-up card on Home
  - resource guide filters and links
  - Decline path
  - session limit
- Play `?demo=1` and time it. Check the console for errors, and capture screenshots for the slides.

## 5. Things in the deck worth fixing (not app work)

- Slide 2 title typo: "ARI'S **PERSONALITIUES**". Also, the slide content describes **needs and barriers**, not personality, so "What Ari and youths need" may fit better.
- There is no slide with **statistics**, and the organisers asked for them. Use `MindAlly Statistics.md` (for example, 57% confide in friends first, 54% don't know how to help, about 1 in 3 youths with severe symptoms).
- There is no slide answering the judges' **"connect digital engagement with real-world support"** feedback. Sections 2–3 of `Youth Impact Hack Proposal - Finals.md` have the content.
- Slide 9 shows the follow-up question inside the debrief. In the app it will appear **a week later on Home**, because that's what "follow-up" means. Update the screenshot after the build.

## 6. Decisions for you

1. **Scope:** P1 only, or P1 + P2? I recommend P1 + items 15–17.
2. **Follow-up placement:** a Home card a week later (my recommendation), or keep it inside the debrief exactly like slide 9?
3. **Certification line:** OK to remove?
