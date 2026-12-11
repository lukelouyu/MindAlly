# MindAlly

MindAlly lets students practise peer support through short, fictional role-play chats with another
learner, with safety rules, an optional AI Hint and links to real support.

| Folder | What it holds |
| --- | --- |
| [`app/`](app/README.md) | The working app: React client, Node server, safety rules and tests. Start here. |
| [`flow/`](flow/) | Product docs: PRD, user journey, screen map, test scenarios, backlog and pre-mortem. |
| [`prototype/`](prototype/README.md) | The earlier clickable HTML prototype and its recording tools. |
| [`assets/`](assets/) | Illustrations used in the designs. |
| `App Development Plan.md` | The plan the app was built from. |
| `peer_feedback.sql` | Draft database schema for written debrief feedback. |

To run the app, see [`app/README.md`](app/README.md). The AI Hint needs an `app/.env` file with
`MINDALLY_AI=1` and `ANTHROPIC_API_KEY`; that file is ignored by git and must never be committed.
