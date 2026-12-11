# MindAlly test scenarios

**Status.** Phase 1 acceptance plan. Execution begins with the working local app in Phase 2. [App requirements](PRD-MindAlly.md) · [Screen map](MindAlly-Screen-Map.md) · [WWAS backlog](MindAlly-WWAS-Backlog.md)

## Setup

Run paired tests with two isolated browser sessions using opaque seats A and B. Use local synthetic cases, clock and network controls, no external requests, and no names or identifying input. Use a distinct scripted demo fixture for Q31. Seed the directory with anonymous mock records for the allowed professional types. An excluded-category fixture tests the allowlist. Point and threshold fixtures are test values, independent of the open reward economics.

The screen IDs trace each objective to the corresponding WWAS card. Every test describes starting conditions, actions and observable results.

## Q01 Home and optional course skipped

**Screens** H01, S01, D01

**Starting conditions and role** Fresh learner; run once without a course record and once with mock completion.

**Actions and checkpoints** Open Home → main destinations appear. Open Find Support → directory opens before a check. Start Practise → S01 opens in either fixture.

**Expected** No login, profile or course gate. A not-yet-due follow-up is absent.

## Q02 Check incomplete or incorrect

**Screens** S01, P01

**Starting conditions and role** A passed this attempt. B has an unanswered or incorrect response.

**Actions and checkpoints** A advances → P01. B attempts to advance → correction, no pairing. B fixes response → P01. Start a fresh practice → S01 again.

**Expected** Each learner passes their own current check, which explains all three safety controls.

## Q03 Random Mode 5-minute happy path

**Screens** P01, P03, C01, C02, C03, F01

**Starting conditions and role** Two local browser instances; both checked, fresh room.

**Actions and checkpoints** A selects default Random and 5 minutes → waits. B selects same → same case and opposite roles. Both ready → shared round begins. Exercise both timers → swap and private debrief.

**Expected** Both windows agree on phase, duration and case. Each gets one base award.

## Q04 Random unavailable, timeout or duration mismatch

**Screens** P01, P03

**Starting conditions and role** Both checked. A chooses 5, B chooses 10. Inject unavailable and error fixtures.

**Actions and checkpoints** Queue both → no mismatched pairing. Trigger errors → explanation and Retry or Back. Retry with matched durations → C01. Open Find Support from wait → accessible.

**Expected** No chat, timer or award until a pair is available and ready.

## Q05 Friend Mode 10-minute code path

**Screens** P01, P02, P03, C01, C02

**Starting conditions and role** Host and friend checked; fresh room.

**Actions and checkpoints** Host selects Friend and 10 minutes → code and duration. Friend joins via valid code → shared preview and host duration. Both ready → round starts.

**Expected** Exactly two seats share one duration. No personal details are needed.

## Q06 Invite still requires recipient check

**Screens** S01, P02, P03, C01

**Starting conditions and role** Host checked; recipient opens the invite in a fresh window.

**Actions and checkpoints** Follow invite → room intent retained and S01 shown. Stop before completing → no active seat is joined. Complete check → available room opens C01.

**Expected** A direct link cannot bypass the short check. Expiry follows Q07.

## Q07 Blank, invalid, expired or full room

**Screens** P02

**Starting conditions and role** Checked joiner; fixtures for each unavailable case.

**Actions and checkpoints** Submit each → exact error with edit, retry or back. Try a valid replacement → normal preview.

**Expected** No failed join creates chat or points. The check remains valid for a retry in the same attempt.

## Q08 Clipboard and platform permission denial

**Screens** P02, D01, F03

**Starting conditions and role** Clipboard unavailable; geolocation and notifications denied.

**Actions and checkpoints** Copy code → manual alternative remains. Enter it manually → join after check. Use manual location and seeded check-in → both work.

**Expected** No camera, microphone, contacts, geolocation or notifications required.

## Q09 Cancel waiting and late result

**Screens** P03, R01

**Starting conditions and role** A waiting in Random; repeat as Friend host. Inject a late match.

**Actions and checkpoints** Cancel → returns to pairing. Deliver late result → cancelled attempt stays closed. Inspect ledger → zero award for the attempt.

**Expected** A stale response cannot reopen a room or start a round.

## Q10 Scenario and role before both Ready

**Screens** C01, C02

**Starting conditions and role** Both paired and checked, neither ready.

**Actions and checkpoints** Inspect preview → same case facts and individual roles. Attempt to send → unavailable. A repeatedly readies → waiting only. B readies → shared start.

**Expected** Before both are ready, chat, countdown and session awards stay off.

## Q11 Role-sensitive opening and mid-round hint

**Screens** C02, C03, M01

**Starting conditions and role** Active round, no first message; then mock replies and swapped role.

**Actions and checkpoints** Open AI Hint → role-specific opening. Close → still no message sent. Request after reply → contextual suggestion. Swap and request → changed role.

**Expected** Hints stay under learner control. Safety actions remain available inside the panel.

## Q12 Timer expiry and role swap

**Screens** C02, C03, M01, F01

**Starting conditions and role** Round one active; a hint panel is open; clock fixture available.

**Actions and checkpoints** Expire round one → hint closes and new roles appear. Ready one seat → wait with timer off. Ready both → fresh same-duration round. Expire round two → F01.

**Expected** One swap and completion, blocked chat between rounds, and routine chat cleared on end.

## Q13 Decline before round start

**Screens** C01, F01, R01

**Starting conditions and role** Preview, with a prior balance and no award for this attempt.

**Actions and checkpoints** A taps Decline → immediate outcome and neutral end for B. Check both balances → no new base award.

**Expected** Previously earned points remain. No reason form, timer, chat or rating requirement.

## Q14 Decline during either round and overlays

**Screens** C02, C03, M01, M02, M03, M04, D01, F01

**Starting conditions and role** Active pair already awarded base points; repeat in rounds one and two and each paired overlay/state.

**Actions and checkpoints** Locate Decline using keyboard or touch → available. Activate → immediate end on both windows. Inspect points and next actions → base kept, Home and Find Support reachable.

**Expected** No confirmation, forced debrief, score deduction or residual chat.

## Q15 Report cancellation, retry and mock acknowledgement

**Screens** M02, C02, F01

**Starting conditions and role** Current pair or reportable outcome, with injected failure followed by success.

**Actions and checkpoints** Open Report → controlled categories. Cancel → valid prior state. Submit failure → Retry. Retry success → mock acknowledgement.

**Expected** No real report, chat or identity transmitted. Exit and points do not depend on reporting.

## Q16 Moderation cue and warning

**Screens** M03, C02

**Starting conditions and role** Active pair; Level 1 and 2 fixture triggers.

**Actions and checkpoints** Trigger 1 → optional cue. Trigger 2 → sending by affected seat disabled until acknowledgement. Acknowledge → continue under the fixture.

**Expected** States are distinct. No point change or automatic lasting restriction.

## Q17 Moderation pause with mutual resume

**Screens** M03, C02, D01

**Starting conditions and role** Active pair, Level 3 fixture with later resolution.

**Actions and checkpoints** Trigger → both timers freeze and chat blocks. Open Find Support → accessible. Clear flag and A continues → wait. B continues → same time and round resume.

**Expected** Both consent and resolution required. Decline and Report stay accessible.

## Q18 Moderation final end

**Screens** M03, F01

**Starting conditions and role** Active pair with base points; Level 4 fixture.

**Actions and checkpoints** Trigger → chat ends for both. Use Find Support → professional directory opens. Inspect routine chat and award → cleared and protected respectively.

**Expected** A final end has support access and no autonomous permanent action.

## Q19 Disconnect and same-seat recovery

**Screens** M04, C01, C02, C03

**Starting conditions and role** Repeat during preview, chat and swap; controlled reconnect window.

**Actions and checkpoints** Disconnect B → interrupted state and disabled send/Ready. Restore B before expiry → same seat, role and phase. In chat → shared remaining time retained.

**Expected** Resumption never restarts the old round or duplicates points. A previously active moderation pause remains in effect.

## Q20 Disconnect expiry and stale reconnect

**Screens** M04, F01

**Starting conditions and role** Round started, one seat disconnected.

**Actions and checkpoints** Advance past expiry → outcome and support for remaining learner. Restore B → session remains ended. Inspect storage → routine chat cleared, earned points kept.

**Expected** No automatic re-pairing, reason or forced survey.

## Q21 Support panel uses current session state

**Screens** D01, C02, M02, F01

**Starting conditions and role** Active pair and advancing clock.

**Actions and checkpoints** Open support → filter and reach Decline/Report. Close → current time still active. Repeat after expiry with panel open → closure shows the actual current phase.

**Expected** Support or Report alone does not pause time or restore stale chat.

## Q22 Private feedback and recipient bonus

**Screens** F01, R01

**Starting conditions and role** Two rounds complete with separate seats.

**Actions and checkpoints** A submits a rating and suggestion → only B can see received feedback while their debrief is open. B skips own form → can proceed. Inspect balances → bonus only on B. Close debrief → routine feedback clears.

**Expected** Written feedback has no points effect. A cannot obtain B’s private balance or feedback for another seat.

## Q23 Skipped ratings, replay and duplicate credits

**Screens** C02, F01, R01

**Starting conditions and role** Retry fixtures for start, finish and rating.

**Actions and checkpoints** Replay start → one base award per seat. Replay finish and valid rating → one recipient bonus. Skip or invalidate rating → no deduction or award.

**Expected** Both participants can leave the optional form without waiting or earning a duplicate credit.

## Q24 Routine data deletion and fixture isolation

**Screens** C02, F01, M02, R01

**Starting conditions and role** Fictional chat and writing, two windows and observable local state.

**Actions and checkpoints** Complete → routine chat gone. Close debrief → routine feedback gone. Repeat with Decline and disconnect expiry. Restart demo → no previous identifiable or routine content persists.

**Expected** Synthetic report acknowledgements remain separate. No real collection, analytics or external transmission.

## Q25 Single voluntary action and skip

**Screens** F01, F02, H01

**Starting conditions and role** Completed practice with no selected action.

**Actions and checkpoints** Open F02 → existing choices plus Skip. Choose two in turn → only last remains. Save → Home, no score change. Repeat with Skip → no saved action.

**Expected** No obligation, recipient identity or proof. Find Support stays available.

## Q26 One-week timing and optional responses

**Screens** H01, F03

**Starting conditions and role** Not-due and due fixtures following a chosen action.

**Actions and checkpoints** Open before due → no prompt. Open when due → asks if opportunity arose. Yes → ask what they did. No, no action, prefer not to answer and Skip → valid outcomes.

**Expected** No contact details, notifications, free text, rewards or real response collection.

## Q27 Professional-only allowlist and four intersecting filters

**Screens** D01

**Starting conditions and role** Synthetic records for counsellor, psychologist and psychiatrist plus an excluded-category fixture.

**Actions and checkpoints** Open → only approved types. Set status, location, cost and type → result intersection. Try excluded record → absent. Inspect cards → mock labels, no live contact.

**Expected** Student support and peer groups never appear in results.

## Q28 Directory loading, empty and error

**Screens** D01

**Starting conditions and role** Delayed load, restrictive facets, failure then recovery.

**Actions and checkpoints** Open delayed → loading announces. Apply incompatible filters → empty with Clear filters. Trigger failure → Retry. Retry → valid results for active facets.

**Expected** Empty, error and loading remain distinct and navigable.

## Q29 Balance, two tiers and simulated redemption

**Screens** R01, M05

**Starting conditions and role** No-awards, ineligible, eligible and stale mock fixtures.

**Actions and checkpoints** Open ledger → base, bonus, Laptop and Vouchers visible. Try ineligible → blocked with explanation. Confirm eligible → one mock completion. Retry or stale → no duplicate. Cancel → prior balance.

**Expected** No real prize, payment, address or identity.

## Q30 Keyboard, focus, status and narrow viewport

**Screens** H01, S01, C01, C02, C03, D01, F01, M01, M02, M03, M04

**Starting conditions and role** Narrow viewport, keyboard-only and screen reader; two windows.

**Actions and checkpoints** Answer check → labelled correction. Ready and swap → announce new stages. Open and close modal → focus stays within and returns. Find Decline and support → controls are reachable at narrow width.

**Expected** No reliance on red alone, control loss, unlabelled modal or tick-by-tick announcements.

## Q31 Fixed Ari demo path

**Screens** H01, S01, P01, P02, P03, C01, C02, C03, F01, F02, F03, D01, R01

**Starting conditions and role** Single evaluator with the labelled scripted fixture.

**Actions and checkpoints** Follow Friend Mode → pre-chat case. Use opener and scripted reply → swap, private feedback and voluntary action. Open seeded check-in, support and points → mock outcomes shown.

**Expected** Scripted peer, clock and records are labelled. Normal pairing is verified independently in Q03 and Q05.

## Q32 Deep link guard and terminal race

**Screens** S01, P03, C01, C02, C03, F01

**Starting conditions and role** No current check at first. Then a live local fixture with simultaneous expiry and Decline.

**Actions and checkpoints** Attempt direct chat → safe redirect. Cause near-simultaneous expiry and exit → one terminal outcome. Replay an old Ready or message → ignored.

**Expected** No direct bypass, duplicate award, session reopening or requirement to rate.

## Handoff checks

Run both pairing happy paths, both durations, each exit, feedback privacy, all four directory facets, one-week follow-up and mock rewards. Record pass, fail or blocked with the fixture and screen ID. Keep planned adult usability observations separate from functional QA. The runnable paired app and the fixed recording demo are separate acceptance paths.
