# MindAlly pre-mortem

[App requirements](PRD-MindAlly.md) · [Test scenarios](MindAlly-Test-Scenarios.md) · [Campus pilot plan](../../Youth%20Impact%20Hack%20Project%20Brief.md#campus-pilot-and-evaluation)

## Failure scenario

Imagine the first guided trial has finished and learners rarely return. A learner felt trapped during an uncomfortable chat, another expected a partner who never arrived, and the team cannot tell whether users benefited or played for rewards. A retained transcript undermines trust. Work back from these failure modes before approving live use.

## Tigers

| Risk | Urgency | What could fail | Evidence or logic |
| --- | --- | --- | --- |
| T1 Safety and loss of control | Launch-blocking | Decline takes multiple steps, a sheet hides it, or Report and professional support disappear during a pause. | Ari needs to decide when to stop. An awkward conversation is foreseeable. |
| T2 Privacy and retention | Launch-blocking | Chat persists after ending or a partner can see another seat’s feedback. Reports leak routine conversation into general logs. | Transport and outcome transitions can retain unintended copies. |
| T3 Pairing availability and round state | Launch-blocking for functional correctness; fast-follow for sustained availability | No partner appears, a wrong room joins, time drifts after reconnect, or a late event reopens a cancelled room. | Both modes are required. Scheduled pilot windows can test availability without promising it. |
| T4 Rewards pressure | Launch-blocking for exit protection; track perceived pressure | A learner stays in an uncomfortable round because they fear losing points or harming the other person’s score. | Protected base points reduce one pressure, while bonuses could still change expectations. |
| T5 Score inflation and duplicate credit | Launch-blocking for ledger integrity; track behaviour | Friends inflate ratings or repeats credit a bonus twice. | Bonuses remain required. A fair ledger and observed behaviour are separate questions. |
| T6 Directory eligibility and fixture confusion | Launch-blocking for product scope | A peer group appears under professional care or a mock record is mistaken for a live service. | The directory has a professional-only allowlist, plus eligibility, cost and location filters. |

## Paper Tigers

- **The full course is a launch dependency.** The core experience can be exercised with the required short check alone. Verify the skipped-course path.
- **The separate scripted demo eliminates the need for working pairing.** The demo serves a recording. Two separate browser seats test actual pairing, timers and exits.

## Elephants

- **Friend Mode may make it harder to keep the conversation fictional.** In a moderated usability session, ask whether the warning and role preview make the boundary clear with someone known.
- **A usable exit may still feel awkward.** Ask privately whether the neutral end message and assurance about keeping points make Decline feel like a genuine choice.
- **Better practice may never transfer.** Ask about opportunity at the one-week check-in. Report action among those who had an opening, and include skipped or no-opportunity counts.
- **Real prizes and temporary identities may pull in opposite directions.** Agree how to handle eligibility and fulfilment while practice stays free of profiles and real identities. Prototype redemption uses fixtures.

## Launch-blocking action plans

| Risk | Mitigation and decision evidence | Suggested owner | Decision checkpoint |
| --- | --- | --- | --- |
| T1 | Run Q13–Q18, Q21, Q30 and Q32. Verify immediate exit, neutral peer outcome, correct moderation choices and focus. | Luke and safety reviewer | Before the Phase 2 local handoff. Define human escalation before a live cohort. |
| T2 | Run Q22 and Q24 across both seats. Inspect expiry, normal completion and early exit. Approve real report retention separately. | Engineering and prospective privacy reviewer | Before the Phase 2 handoff, then before live trial sign-off. |
| T3 | Run Q03–Q10, Q19–Q20 and Q32 in two isolated browser sessions. Agree scheduled trial windows and track wait and abandonment. | Engineering and prospective campus host | Local recovery before Phase 2 handoff. Availability plan before inviting volunteers. |
| T4 | Explain protected base points in S01 and F01. Run Q13–Q14. Ask consenting adults privately about perceived pressure. | Product and evaluation owner | Wording by Phase 2 review. Pressure review before expanding the cohort. |
| T5 | Enforce one award per eligible event. Test retries and seat-only visibility. Watch for reciprocal inflation in agreed evaluation data. | Engineering and evaluation owner | Ledger checks before the Phase 2 handoff. Monitor before money-backed rewards. |
| T6 | Run Q27–Q28, including the excluded mock record. Assign an owner for verifying service types, fees and official links. | Directory owner and engineering | Mock allowlist before Phase 2 handoff. Verify live entries before a field trial. |

Use the team’s [submission timeline](../../README.md#timeline-and-decision-points) for the local handoff dates. Any wider release requires a separate readiness review. Campus, safety and privacy roles remain prospective until confirmed.
