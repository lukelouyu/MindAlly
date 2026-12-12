# MindAlly

**Practise how to be there for a friend.**

🏆 **1st Runner-Up, Mental Health track: Youth Impact Hack Social Hackathon 2026**, organised by The Youth Side.

MindAlly is a mobile web app by **Team Minders** (Youth Impact Hack 2026, Mental Health track). Young people in
Singapore rehearse supporting a friend through short, fictional role-play chats with another learner, then find
the right professional help when a friend needs more.

📄 **[Final presentation (PDF)](docs/presentation/MindAlly-Presentation.pdf)** ·
📘 [User Guide](docs/UserGuide.md) · 🛠 [Developer Guide](docs/DeveloperGuide.md) ·
🏷 [Release v0.1](https://github.com/lukelouyu/MindAlly/releases/tag/v0.1)

## The problem

- **Young people turn to friends first.** Among youths with severe or extremely severe symptoms, 69.1% sought
  some form of help: 57.9% turned to family or friends, and only 20.1% used medical services
  (Subramaniam, 2025, National Youth Mental Health Study).
- **Friends feel unprepared.** In our interviews, youths said they hesitate to reach out because they fear
  overstepping, saying the wrong thing or making things worse, and they lack practice and experience.
- **Help is hard to find.** Youths want one clear, simple place to see what support exists when coping alone is
  not enough. Existing portals such as mindline.sg offer a lot, but can feel cluttered, without colour coding or
  clear priorities.

## Project goals

1. Help youths feel more comfortable and confident supporting peers with mental-health difficulties, through
   guided, low-stakes practice.
2. Direct youths in Singapore to the help available, through a simple, user-friendly interface.

## What MindAlly does

| Function | Status in v0.1 |
| --- | --- |
| **1. Practise through role-play.** Short lessons and an assessment unlock live practice. Pair in Random Mode or with a friend's room code, complete a safety briefing, see your role before the timer starts, and swap roles after a 5 to 10 minute round. An **AI Hint** suggests a reply, and safety checks hold messages that could make someone feel unsafe. **Decline**, **Report** and **Find Support** stay visible. After both rounds, a private debrief lets partners rate each other; ratings add bonus points. | Working |
| **2. Resource guide (Find Support).** Filter services by school or work status, location, institution and cost. See healthcare professionals, student supporters and support circles at a glance. The AI Hint can point to the same services during practice. | Working |
| **3. Online forum.** Share experiences voluntarily and learn from others. Launches only once enough trained moderators are in place. | Preview only |
| **Online courses and in-person workshops.** Courses on mental-health literacy, psychological first aid, mindfulness, empathy, active listening, non-violent communication, and trust and consent, co-created with Singapore mental-health organisations; facilitated role-play workshops with student wellness managers and social workers. | Proposed |

## Why continued practice matters

Our system-dynamics model of campus peer support (see the presentation) simulates active peer supporters over
24 weeks. With practice, it reaches **27.4%** at week 8. Ongoing practice builds a reinforcing habit loop that
reaches **32.8%** by week 24; if practice stops at week 8, readiness decays and support falls to **18.1%**.
These are model outputs from illustrative inputs, not measured results.

## Safety by design

| Risk | How MindAlly responds |
| --- | --- |
| People stop after the first session | Points reward repeated practice; base points are kept after Decline. |
| Abuse of the reward system | At most 5 sessions per 5 hours, including at most 2 in Friend Mode. Settings shows a countdown to each reset. |
| Sensitive details or inappropriate remarks | A briefing asks for fictional details; local rules and an optional AI check hold harmful or identifying text; reports go to a human moderator. |
| A genuine disclosure of suicidal thoughts or self-harm | The exercise pauses or ends, Find Support is shown, and the learner can reach professional help directly. |

MindAlly is for fictional practice. It is not a crisis service: in an emergency, call **995**, or the
**SOS 24-hour Careline at 1767**.

## Proposed pilot

| Phase | When |
| --- | --- |
| Plan the app | Weeks 1–2 |
| Build the first version | Weeks 3–6 |
| Test with students | Weeks 7–8 |
| Try on campus | Weeks 9–12 |
| Expand on campus | Months 4–6 |
| Add more features | Months 7–12 |

The pilot aims to involve 100 peer student supporters across NUS faculties and hostels. Dates depend on the host
and on safety approvals.

**Support we need:** trained professionals (such as licensed psychologists or counsellors) to improve the AI
Hint; funding for building and publicising the app; people to moderate, create courses and facilitate
workshops; testers; and partner organisations for courses, credibility and reach.

## Repository

| Folder | What it holds |
| --- | --- |
| [`app/`](app/README.md) | The working app: React client, Node server, safety rules and tests. Start here. |
| [`docs/`](docs/) | User Guide, Developer Guide, diagrams and the [final presentation](docs/presentation/MindAlly-Presentation.pdf). |
| [`flow/`](flow/) | Product docs: PRD, user journey, screen map, test scenarios, backlog and pre-mortem. |
| [`prototype/`](prototype/README.md) | The earlier clickable HTML prototype and its recording tools. |
| [`assets/`](assets/) | Illustrations used in the designs. |
| `App Development Plan.md` | The plan the app was built from. |
| `peer_feedback.sql` | Draft database schema for written debrief feedback. |

## Run it

You need Node.js 24 or newer. In `app/`, run `npm ci`, then `npm run dev`, and open <http://localhost:5173>.
Full steps are in the [User Guide](docs/UserGuide.md#quick-start) and [`app/README.md`](app/README.md).

The AI Hint needs an `app/.env` file with `MINDALLY_AI=1` and `ANTHROPIC_API_KEY`. Git ignores that file; never
commit it. Without a key, the app uses reviewed hints.

## References

- Mindline.sg. (n.d.). *Mindline.sg*. Retrieved December 10, 2026.
- Subramaniam, M. (2025). *Bridging research and communities: Advancing mental health policy through
  epidemiological studies* [Conference presentation]. NMRC Awards Ceremony and Research Symposium.
- Team Minders. (2026). *MindAlly system dynamics model and pilot measures* [Unpublished project materials].

**AI declaration:** Claude and ChatGPT/Codex were used to generate diagrams and to build the app.
