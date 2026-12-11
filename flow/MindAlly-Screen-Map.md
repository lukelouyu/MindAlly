# MindAlly information architecture and screen map

[App requirements](PRD-MindAlly.md) · [Ari’s journey](MindAlly-Ari-Journey.md) · [WWAS backlog](MindAlly-WWAS-Backlog.md) · [Test scenarios](MindAlly-Test-Scenarios.md)

## Navigation

Home leads to **Practise**, **Find Support** and **Points & Rewards**. The optional **One-week check-in** appears when due. The website and mobile layouts use the same screen IDs and flow. During practice, the session controls take precedence over home navigation. Back or close returns to the current valid session state, or the outcome screen if the session ended while a panel was open.

**Practice path** H01 → S01 → P01 → P03 for Random Mode, or P01 → P02 → P03 for Friend Mode → C01 → C02 round one → C03 → C02 round two → F01 → F02 → H01 → F03 when due. A Friend Mode invite takes the recipient to S01 first and carries the room reference through the check. Either learner can reach D01 throughout practice. R01 and M05 handle points and mock redemption. The optional course belongs to a later phase. Both learners complete S01 regardless of course status.

The main branches rejoin at the scenario preview.

```mermaid
flowchart LR
    H[Home] --> S[Safety check]
    S --> P[Pairing choice]
    P --> R[Random wait]
    P --> F[Friend room and wait]
    R --> V[Scenario and role preview]
    F --> V
    V --> A[Round one]
    A --> W[Role swap]
    W --> B[Round two]
    B --> D[Private debrief]
    D --> X[Voluntary action]
    X --> K[Optional one-week check-in]
    V --> E[Decline or early end]
    A --> E
    W --> E
    B --> E
```

**Safety and back behaviour.** Use red **Decline** as a direct action without a confirmation modal or a reason form. It ends the pair’s practice and protects base points already earned. It is available from the paired preview, rounds, role swap, interrupted or moderated states, and those states’ overlays. In the solo queue or room wait, **Cancel** is the exit. **Report** is available once the pair exists and on the current session’s outcome screen while its opaque report reference is available. **Find Support** is available from Home and relevant onboarding, pairing, session and reflection screens. A session overlay that traps focus exposes these controls in its own focus order as applicable. Leaving a panel returns focus to its trigger when the underlying state is still current.

## Screens

### H01 Home

Orient the learner with the fictional premise and the three main actions. Show an optional F03 entry when due. A direct invite opens S01 with the room intent intact. Home requires no account or profile. If no follow-up is due, the practice and support actions remain primary. Opening a fresh practice always leads through S01.

### S01 Safety briefing and boundaries check

Before every role-play, both learners acknowledge that they will stay in the fictional scenario, keep identifying details out of chat, and know how to use **Decline**, **Report** and **Find Support**. Use a short check with plain-language choices and a correction in place on an incorrect response. Keep Continue unavailable until the check is complete. Browser Back returns to Home or the valid previous step without granting access. The check remains valid for retries in the same pairing attempt and resets for a new practice. **Find Support** is accessible even if the check is skipped or incomplete.

### P01 Pairing mode and round length

**Random Mode** is selected by default. It matches another available learner in the same 5- or 10-minute duration. **Friend Mode** pairs someone already known using an invite or room code. In Friend Mode the host chooses the duration and the joiner sees the room’s duration before practice. The first suggested duration is 5 minutes, with 10 minutes equally selectable before starting. A failed attempt returns to the same mode where practical. Show any availability or validation message beside the initiating action.

### P02 Friend Mode room

Offer Create room and Join room. A host sees a copyable invite or room code and the selected duration, then waits in P03. The joiner may paste or type a code or enter by invite after S01. Validate blank, invalid, expired and unavailable/full rooms. Keep Retry and Back available. If browser clipboard access is denied, show the code as selectable text and let participants type it. Local fixtures distinguish all room outcomes. No account, contact list or personal details are needed.

### P03 Waiting for partner

Show mode, duration and waiting status. Random matches one eligible available seat. Friend waits for the other seat on that invite or code. A successful current match routes both seats to C01. The wait can end with an inline unavailable/retry state. **Cancel** releases the request or hosted room attempt and returns to P01 or P02, with no points for an unstarted session. Late results from cancelled attempts are ignored. **Find Support** remains available.

### C01 Scenario preview and assigned role

Show the same fictional title and facts to both participants and the assigned role to each. Example:

> **A groupmate has missed two project meetings.** They are usually upbeat. One learner plays Ari, who wants to check in privately. The other plays the groupmate, who can choose to talk or ask for space.

Show the selected duration and a **Ready** action. When one person is ready, show that they are waiting. Chat composition, incoming chat and the round timer stay disabled until both are ready and both have a current check. Start round one together and award base points once at the start. **Decline** at preview ends the pair and keeps any existing balance. This unstarted pair adds no new base points. **Report** and **Find Support** remain available.

### C02 Role-play chat and timer

One surface serves round one and round two. Show a round indicator, role, shared countdown, conversation and text composer. The peer is identified by an assigned role or generic seat label. **AI Hint** can suggest an opening before the first message and a response later. **Decline**, **Report** and **Find Support** stay available. Disable sending during a pause or interruption. When the first timer expires, stop chat and move to C03. When the second expires, stop chat, delete routine messages and move to F01. Opening a hint, report or directory panel leaves the current timer running unless a moderation or connection pause applies.

### C03 Role swap

After round one, swap assigned roles and show the same case plus each person’s updated role. Show the selected duration again. When both confirm readiness, open round two with a fresh timer of that duration. Chat is disabled while waiting. Render each transition once. **Decline**, **Report** and **Find Support** remain reachable.

### F01 Session outcome and private debrief

Show a neutral outcome for completion, Decline, moderation end or disconnect expiry. In an early outcome, state that earned base points are kept. Offer Home, **Find Support** and **Report** when a report reference is available. Early exit requires no reason, rating or debrief.

After both rounds, allow one optional private rating per participant about observable support skills, and separate optional written feedback. The learner can submit or skip and move to F02 without waiting. A submitted rating can create only a bonus for the recipient. Use the same mock participant’s existing balance when rendering points. During the debrief, each learner sees only the feedback meant for them. Once they have submitted or skipped, incoming feedback can appear while the debrief is open. Written feedback does not change points and is cleared when the debrief ends. Chat history is already deleted here.

### F02 Voluntary real-world action

Offer at most one choice using existing actions: check in privately and leave a pause, invite someone to an ordinary group activity, or ask permission before giving advice. Give a clear **Skip** choice. Explain to try it only if a suitable opportunity arises. Show a simple acknowledgement and return Home. Use an in-memory demo selection with no name, recipient details, proof or points. **Find Support** remains available.

### F03 One-week check-in

When due, Home offers the voluntary check-in. Ask “Did a suitable opportunity arise?” and, if yes, “What did you do?” Use structured answers, including no action and prefer not to answer. Skip or complete returns Home. **Find Support** remains available from this screen. The fixed demo uses a seeded due state. It sends no notification and collects no real response. A future real pilot’s follow-up consent and delivery method are open.

### D01 Find Support

A standalone destination from Home or a panel from the active journey. Filter by **status** (secondary school, junior college, polytechnic, university, young working adult), **location** (Singapore area or online where applicable), **cost** (free or paid) and **support type**. **Counsellors**, **psychologists** and **psychiatrists** are the only types. Apply active facets together. Show loading, results, no results, and load error with Retry; provide Clear filters for no results. Use the location qualifier selected by the learner without asking for device location. Cards describe eligibility, service type, cost and area. Actual provider links require verified data. Phase 2 fixtures are clearly labelled mock and have no working provider contact link. Returning restores prior navigation and the current valid round state. The active session’s **Decline** and **Report** remain available within the panel.

### R01 Points and rewards

Show the learner’s own balance, separate base points from earned rating bonuses, and display **Tier 1: Laptop** and **Tier 2: Vouchers**. Show no-awards-yet and ineligible states with plain explanations. Demo eligibility can be seeded until real point amounts and thresholds are agreed. A trial redemption opens M05. Home remains reachable.

## Modals and full-screen states

### M01 AI Hint

Available in C02 before the first message and later in the round. Match the current role and situation. Show a short curated mock opening or response suggestion. The learner controls what gets sent. Closing returns to compose if the round remains active. If time expires or the session ends while this is open, dismiss it and announce the new stage. **Decline**, **Report** and **Find Support** stay available as relevant.

### M02 Report

Available from a pair, its actionable moderation/interruption contexts and its outcome screen while a report reference exists. Allow a synthetic concern category and a mock acknowledgement. Keep Cancel, status and retry on failure. Submit no real report, personal details, chat transcript or external request in the prototype. Reporting does not alter points or require the learner to stay. **Decline** remains available before the session ends. **Find Support** stays accessible.

### M03 Moderation states

Use the four levels already in the project brief. Level 1 is an inline gentle cue in C02. Level 2 is a warning requiring acknowledgement before the sender can continue. Level 3 blocks chat and pauses the shared timer. Resume only after the mock concern is resolved and both choose to continue. Level 4 ends the session and shows F01 with **Find Support**. **Decline** remains immediate. Longer restrictions in a future pilot require human review. Mock triggers exercise the UI without using sensitive real content. [Moderation rules](../../Youth%20Impact%20Hack%20Project%20Brief.md#coaching-and-moderation-levels)

### M04 Connection interrupted

For a paired preview, role swap or active chat, freeze the shared state if a participant disconnects. Show reconnecting and disable send/Ready. If the same mock seat returns within the defined interval, recover the same round, role and remaining time without awarding base points again. If moderation had already paused the session, restore that paused state and its resolution rules. Expiry ends the session and routes the remaining peer to F01, with earned points kept and routine messages cleared. Both can leave without giving a reason. Keep **Find Support** and available safety controls reachable. Choose the real reconnect interval before a live trial.

### M05 Mock redemption

Show the selected tier and whether the mock balance qualifies. The eligible fixture opens an explicit simulated confirmation. Reject duplicate submit and ineligible or stale state. A mock completion changes only mock state. It collects no shipping, identity or payment details and never fulfils a prize. Return to R01 with the mock result. Confirm real prize terms separately.

## State and data rules

| Topic | Rule |
| --- | --- |
| Session transitions | One active phase and one timer source per pair. Ready, round expiry, end, base credit and rating bonus are safe to receive more than once without duplication. A terminal session cannot restart or accept messages. |
| Points | Earn base points once at first round start. Preview and queue cancellation do not add points. **Decline** never removes points. Only a partner’s submitted post-round-two rating may add a bonus, with amount and mapping left open. |
| Privacy | Use opaque temporary seats. Clear routine chat immediately on session end and clear routine private feedback when debrief closes. Reports in the local build are synthetic acknowledgements. Document any real report evidence policy separately before trial. |
| Permissions | Core flow asks for no camera, microphone, contacts, geolocation or notification permissions. If clipboard access is declined, let learners manually copy, select or type the code. |
| Accessibility | Controls have visible text and accessible names. Use text as well as red for **Decline**. Give stage changes and results meaningful announcements, avoid announcing each countdown tick, keep focus inside an open modal and restore focus after closure. |
| Scripted demo | Fixed path uses Ari in Friend Mode, the missed-meetings case, an opening hint, a request for space, role swap, private feedback, one voluntary action and a seeded one-week check-in. The scripted peer and clock are labelled. Smoke-test normal Random and Friend pairing with two local windows separately. |

[WWAS backlog](MindAlly-WWAS-Backlog.md) · [Mapped QA](MindAlly-Test-Scenarios.md)
