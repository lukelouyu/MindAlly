# MindAlly app requirements

**Phase 1 for review.** This is the implementation brief for the working MindAlly app. [Journey](MindAlly-Ari-Journey.md) · [Screen map](MindAlly-Screen-Map.md) · [WWAS backlog](MindAlly-WWAS-Backlog.md) · [Test scenarios](MindAlly-Test-Scenarios.md) · [Pre-mortem](PreMortem-MindAlly-2026-12-05.md)

## 1. Summary

MindAlly lets two young people practise a fictional peer-support conversation, experience both roles, and choose one respectful action to try in real life. The first audience is Singapore tertiary learners such as Ari, who wants to check in after a groupmate misses two meetings but worries about pushing. The next phase builds a working local app with real two-window pairing and a separate scripted demo.

## 2. Contacts

Luke owns the UI and prototype. The team plan identifies technical, nursing, business and evaluation responsibilities. Confirm the person who signs off safety copy and pilot readiness before any live trial. [Team responsibilities](../../README.md#who-owns-what)

## 3. Background

Five exploratory interview responses identified uncertainty about what to say, wanting to respect privacy and boundaries, and friction finding suitable support. Four responses covered all eight questions and one answered only questions 4–8. The sample informs Ari and the scenarios. A wider sample is needed to estimate how common the barriers are. [Interview findings](../../Youth%20Peer%20Support%20Persona.md) · [Project proposal](../../Youth%20Impact%20Hack%20Proposal.md)

## 4. Objective

**Primary** Move from awareness to a concrete, respectful action when an appropriate opportunity arises. **Secondary** Practise including people while respecting what they want to share. **Complementary** Make it easier to identify a suitable route to professional support.

| Key result for evaluation | Observable measure and checkpoint |
| --- | --- |
| Participants can complete and understand the guided journey | In the proposed 5–8-adult usability test, report counts completing the briefing, understanding their role before chat, swapping roles, finding **Decline**, and locating a suitable professional listing. Compare two comparable fictional cases using the existing 0–6 rubric. |
| Participants have a way to apply a skill | In the proposed closed 20–24-adult campus trial, report one-week responses over invitations, then actions taken over respondents who had a suitable opportunity. Report skipped responses separately. |
| The working build meets the safety and privacy requirements | Before Phase 2 handoff, run the linked scripted and two-window QA cases. Required checks include gating, early exit, timer synchronisation, private bonuses, professional-only filters and routine-message deletion. |

These are proposed checks, not results. All prototype state and examples use fixtures. Pilot evaluation is separate and voluntary. [Pilot plan](../../Youth%20Impact%20Hack%20Project%20Brief.md#campus-pilot-and-evaluation)

## 5. Market segments

- **Learners who hesitate to check in.** They need an opening line and practice responding to silence or a request for space before a real conversation.
- **Learners uncertain about the next step.** They want to offer help with permission, respect a boundary or find appropriate professional support. Ari can move between these two situations.

## 6. Value propositions

| JTBD element | Hesitant check-in | Unsure what to do next |
| --- | --- | --- |
| Who | A learner like Ari who notices a change in a groupmate | A learner who worries they may overstep or offer the wrong support |
| Why | Start a private, respectful conversation | Respond to a boundary and make an appropriate support offer |
| What before | Rehearse alone, ask a friend loosely, or put off the message | Guess what might help or search several pages without clear eligibility or cost |
| How | Preview the case, use an opening hint and try both roles with another learner | Practise accepting a boundary, reflect privately and filter professional services |
| What after | Have words to use and choose one action to try at the right moment | Know when to give space and how to find a relevant professional route |
| Alternatives | A friend’s advice, a training workshop or a mock listener chat | A campus or service provider’s directory, or asking a trusted person |

MindAlly offers brief reciprocal practice for everyday student situations with a way to carry one skill into real life. It also gives learners a professional support directory they can consult on their own terms.

## 7. Solution

**Journey.** Home → safety briefing and boundaries check → pairing → scenario and assigned role preview → two timed rounds with a role swap → private reflection → optional real-world action → voluntary one-week follow-up. **Find Support** is reachable along the way.

**Required behaviour.** **Random Mode** is the default and matches an available learner for the selected duration. **Friend Mode** uses an invite or room code. Both participants pass the short check each session and review the scenario and their assigned role before chat or timer starts. Rounds last 5 or 10 minutes. **AI Hint** offers an optional opening line or response prompt. Red **Decline** ends practice immediately without asking for a reason and keeps earned points. **Report** and **Find Support** remain reachable when relevant.

**Support and rewards.** **Find Support** lists professional services from counsellors, psychologists and psychiatrists only. Filters are status, location, cost and support type. Both participants earn base points once when the first round starts. Private ratings after both rounds can only add a bonus. Optional written feedback is separate. The reward tiers are **Tier 1: Laptop** and **Tier 2: Vouchers**.

**Implementation recommendation for review.** React, TypeScript and Tailwind for the mobile-first web interface, with a local TypeScript WebSocket server for real pairing and shared round state across browser windows. Keep the deterministic scripted demo available separately. Session seats are opaque and temporary. Routine chat is deleted at session end. The prototype uses fictional or synthetic inputs and in-memory state, with no profiles or real data collection. Hints and moderation decisions come from controlled fixtures. Monetary redemption is simulated without fulfilment or personal details.

**Open decisions.** Confirm stack and whether the first local build must be usable on two devices or just two browser windows. Confirm points amounts, rating scale and bonus mapping, redemption thresholds and limits, and eligibility rules for real prizes. Before any real pilot, confirm the professional listings, the disconnect/reconnect interval, and human moderation and report retention arrangements.

## 8. Release and build order

Phase 1 is this flow specification and review. Phase 2 is a working local app with both pairing modes, all required controls and states, plus the scripted demo. A later closed trial would need a host, up-to-date professional directory entries and operational safeguards. Skipping or having no record of the optional course has no effect on the core flow. The existing proposal places the full course, consultations and forum in later phases outside this build.

The order below uses qualitative impact, effort, risk and strategic fit. The interviews provide themes and examples, so numerical opportunity scores would be speculative. All five bundles are in the local MVP. Order reflects dependency and build sequence.

| Rank | MVP bundle | Impact | Effort | Main risk and trade-off | Fit |
| ---: | --- | --- | --- | --- | --- |
| 1 | Safety check, **Decline**, **Report** and moderation | High | Medium | Immediate exit and fair handling need verification before live pairing can be demonstrated. | Required for consent and boundaries |
| 2 | Random / Friend pairing and scenario preview | High | Medium | Implement two seats and room outcomes before adding variations in cases. | Establishes the two-person experience |
| 3 | Timed conversation, AI Hint and role swap | High | High | Shared time and correct transitions matter more than generative coaching. | Gives learners both perspectives |
| 4 | Private feedback, voluntary action and one-week check-in | High | Medium | Use structured follow-up to preserve privacy and demonstrate transfer. | Direct link to the primary outcome |
| 5 | Professional filters and points / rewards details | High | Medium | Directory access starts with the safe shell from rank 1. Fixture prices and rewards must read as demo data. | Support and repeat participation |

**Later implementation within scope.** Production directory maintenance, human moderation, durable privacy-preserving progress and real prize fulfilment require confirmed processes. Link visible product decisions to the [test scenarios](MindAlly-Test-Scenarios.md).
