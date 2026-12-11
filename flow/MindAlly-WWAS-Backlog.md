# MindAlly user stories, job stories and WWAS backlog

[Screen map](MindAlly-Screen-Map.md) · [Journey jobs](MindAlly-Ari-Journey.md#key-jobs-to-be-done) · [Test scenarios](MindAlly-Test-Scenarios.md)

Each item uses the 3 Cs. The title and user story are the card. The job story and Why/What explain the conversation. Acceptance confirms the outcome for both story forms. Each item has one buildable surface and can be developed against fixture state. Shared state contracts between paired screens are in the screen map. **P0** items are safety or core-flow dependencies. **P1** items follow them in build order and still ship in the required local MVP.

## H01 Home

**P1 · Local MVP · J1, J4, J5**

**User story** As a learner, I want to find practice, support and points from one entry, so I can choose my next step without signing in.

**Job story** When I’ve just opened MindAlly, I want to see what I can do, so I can start with the option I need.

**Why** A clear entry reduces uncertainty and makes support reachable.

**What** Provide Home with the three destinations and optional due check-in. [Design reference](MindAlly-Screen-Map.md#h01-home)

**Acceptance**

- Home describes fictional practice plainly.
- Practise opens S01 for a new attempt.
- Find Support opens D01 without a briefing check.
- Points & Rewards opens the current learner’s R01.
- The F03 entry appears only when it is due in the current fixture.
- A valid invite keeps its room intent through S01.

## S01 Safety briefing and boundaries check

**P0 · Local MVP · J1, J3**

**User story** As a learner, I want to understand the rules before pairing, so I can feel in control of my participation.

**Job story** When I’m about to start any role-play, I want to check the boundaries and exit options, so I can choose whether to practise.

**Why** Consent and privacy apply before contact in both modes.

**What** Present the short required check and keep safe alternatives visible. [Design reference](MindAlly-Screen-Map.md#s01-safety-briefing-and-boundaries-check)

**Acceptance**

- The screen describes fictional practice and keeping identifying details out.
- The screen explains Decline, Report and Find Support.
- Each learner completes the check for the current attempt before joining or matching.
- An incomplete or incorrect response cannot advance and receives plain correction.
- A course skip, absence or completion leaves the same check in place.
- Find Support is available before passing, and a fresh attempt requires the check again.

## P01 Pairing mode and round length

**P0 · Local MVP · J1, J2**

**User story** As a learner, I want to choose a mode and duration, so I can practise in a way that feels manageable.

**Job story** When I’m ready to practise, I want to pick a partner route and round length, so I can know what I’m committing to.

**Why** Ari can choose familiarity while another learner can match by availability.

**What** Make Random and Friend distinguishable and establish shared timing. [Design reference](MindAlly-Screen-Map.md#p01-pairing-mode-and-round-length)

**Acceptance**

- Random Mode is selected by default.
- The screen explains that Random matches an available learner.
- Friend Mode explains pairing with someone known using an invite or room code.
- Round lengths are 5 and 10 minutes, with a 5-minute suggested default.
- Random starts P03 for the chosen duration. Friend opens P02.
- Returning from a recoverable pairing error preserves the choice.

## P02 Friend Mode room

**P0 · Local MVP · J1**

**User story** As a learner, I want to create or join a room, so I can practise with someone I know.

**Job story** When a friend is available, I want to exchange a code or invite, so I can enter the same fictional practice without a profile.

**Why** The familiar-partner route gives learners a practical alternative.

**What** Provide create, join and safe code recovery. [Design reference](MindAlly-Screen-Map.md#p02-friend-mode-room)

**Acceptance**

- A host can see the invite or room code and chosen duration.
- A joiner’s attempt requires that learner’s own safety check.
- A valid available room connects the two matching seats with the host duration.
- Blank or invalid code gets an inline error and remains editable.
- An expired or full room offers a retry or return without points.
- Clipboard denial leaves the code visible and selectable and manual entry available.

## P03 Waiting for partner

**P0 · Local MVP · J1, J3**

**User story** As a learner, I want to see pairing status and cancel when needed, so I can remain free to stop before practice.

**Job story** When matching takes a while, I want to know whether to wait or leave, so I can make a choice without pressure.

**Why** Availability is a likely drop-off point in both modes.

**What** Show the current wait state and handle stale or failed matches. [Design reference](MindAlly-Screen-Map.md#p03-waiting-for-partner)

**Acceptance**

- The view shows the selected mode and duration while waiting.
- Random only matches an available learner with matching duration.
- A Friend room waits for the seat on that active invite or code.
- A valid match routes both seats to C01 together.
- Cancel leaves the queue or room without a base award; a late match is ignored.
- Unavailable or failed matching offers retry or back and keeps Find Support reachable.

## C01 Scenario preview and assigned role

**P0 · Local MVP · J1, J2, J3**

**User story** As a learner, I want to read the case and my role before chat, so I can know what I’m practising and on whose terms.

**Job story** When a partner joins, I want to see the scenario and my assigned role before the timer, so I can enter the conversation prepared.

**Why** Advance only after both learners have the context and permission to begin.

**What** Use one shared case and a role cue per seat. [Design reference](MindAlly-Screen-Map.md#c01-scenario-preview-and-assigned-role)

**Acceptance**

- Both seats see the same fictional scenario and duration.
- Each seat sees its assigned role before chat or the timer starts.
- Ready is available after the short check for each seat.
- One ready learner waits with no chat, countdown or session award.
- Both ready starts round one and credits both seats once.
- Decline ends the preview without added base points, with Report and Find Support reachable.

## C02 Role-play chat and timer

**P0 · Local MVP · J1, J2, J3**

**User story** As a learner, I want to practise a timed conversation, so I can try a respectful opening and response with another person.

**Job story** When the case is ready, I want to talk in my current role with a visible timer, so I can concentrate without guessing when my turn will end.

**Why** Timed practice supports the role reversal and keeps commitment clear.

**What** Reuse one chat view for both rounds with immediate safety controls. [Design reference](MindAlly-Screen-Map.md#c02-role-play-chat-and-timer)

**Acceptance**

- Both seats see the same round and remaining time for the selected duration.
- The active role is readable and the chat works with fictional content only.
- AI Hint opens from before the first message or during the round.
- Decline ends the pair without a reason, keeps earned base points and requires no debrief.
- Report and Find Support remain reachable; send is disabled during a pause.
- Round-one expiry opens C03 once; round-two expiry ends chat, deletes routine messages and opens F01.

## C03 Role swap

**P0 · Local MVP · J2, J3**

**User story** As a learner, I want to review my new role between rounds, so I can experience the situation from both sides.

**Job story** When the first round ends, I want to see the case and new role before chatting again, so I can understand the second perspective.

**Why** The role switch is central to practising the recipient’s experience.

**What** Halt the first round and prepare both learners for the next one. [Design reference](MindAlly-Screen-Map.md#c03-role-swap)

**Acceptance**

- Round-one expiry stops sending and announces the swap.
- Both users retain the same shared case.
- Each seat privately sees its opposite role before round two starts.
- One ready learner waits while chat and timer remain off.
- Both ready begins round two once with the same full duration.
- Decline, Report and Find Support remain reachable during the swap.

## F01 Session outcome and private debrief

**P0 · Local MVP · J2, J3, J4**

**User story** As a learner, I want to see what happened and offer private feedback if I want, so I can reflect while retaining control over my exit.

**Job story** When practice has ended, I want to see what I earned and privately exchange useful advice, so I can leave with one improvement or take space.

**Why** Useful feedback can help transfer skills. Early exit must stay low pressure.

**What** Show completion and early outcomes with optional ratings and writing after two rounds. [Design reference](MindAlly-Screen-Map.md#f01-session-outcome-and-private-debrief)

**Acceptance**

- Early outcomes state the practice ended and keep any earned points.
- Early exits require neither a reason nor a rating, and offer Home or Find Support.
- Completed practice permits one optional rating per seat and optional written feedback independently.
- A valid rating credits the recipient only, never deducts and cannot credit twice.
- Feedback is visible only to the intended learner in the current debrief and expires when it closes.
- Skip or submit advances without waiting. Routine chat is unavailable here and Report is available if a reference exists.

## F02 Voluntary real-world action

**P1 · Local MVP · J4**

**User story** As a learner, I want to choose at most one respectful action, so I can use a rehearsed skill when a situation is appropriate.

**Job story** When I’ve finished reflecting, I want to pick one small action or skip, so I can decide what fits my real circumstances.

**Why** A voluntary next step connects practice to the primary outcome.

**What** Offer existing action choices, an explanation and Skip. [Design reference](MindAlly-Screen-Map.md#f02-voluntary-real-world-action)

**Acceptance**

- Show the action option only after the applicable completed debrief.
- Offer the existing check-in, inclusion and ask-before-advice choices.
- The screen states the action is voluntary and only for a suitable opportunity.
- Exactly zero or one action can be kept per completion.
- Skip or save returns Home and changes no points.
- The mock flow asks for no recipient details or proof and retains Find Support.

## F03 One-week check-in

**P1 · Local MVP · J4**

**User story** As a learner, I want to say whether I had a chance and what I did, so I can reflect without sharing private details.

**Job story** When a week has passed, I want to give a short answer if I choose, so I can record a learning moment without an obligation.

**Why** The follow-up separates capability from the availability of a suitable opening.

**What** Show a voluntary, structured follow-up using a seeded due state. [Design reference](MindAlly-Screen-Map.md#f03-one-week-check-in)

**Acceptance**

- Home links to the follow-up only when it is due in the fixture.
- The first question asks whether a suitable opportunity arose.
- A Yes answer exposes the question about what the learner did.
- No opportunity, no action and prefer not to answer are accepted where applicable.
- Submit or Skip returns Home without changing points, and Find Support is reachable before answering.
- The flow asks for no screenshots, names, free-text details or actual participant record.

## D01 Find Support

**P0 · Local MVP · J5**

**User story** As a learner, I want to filter professional services, so I can identify an option that fits without entering personal information.

**Job story** When I want support for myself or someone else, I want to narrow services by eligibility, location, cost and type, so I can choose a suitable professional route.

**Why** Professional-only results make the directory’s role clear.

**What** Provide one directory available standalone or during an active journey. [Design reference](MindAlly-Screen-Map.md#d01-find-support)

**Acceptance**

- Only counsellor, psychologist and psychiatrist records can appear.
- Status, location, cost and support type facets can be combined and cleared.
- Loading, no results and error have different messages and appropriate next actions.
- Mock cards are labelled and contain no live contact or booking link.
- Location can be selected without device location permission.
- From an active pair, access, back navigation and current Decline/Report remain available.

## R01 Points and rewards

**P1 · Local MVP · J3, J4**

**User story** As a learner, I want to see the points I earned and the reward tiers, so I can understand progress without comparing myself to others.

**Job story** When I’ve practised or received feedback, I want to see base and bonus amounts separately, so I can know what the balance reflects.

**Why** A transparent balance helps prevent misunderstandings about leaving early.

**What** Show the learner’s own balance and the two proposed tiers. [Design reference](MindAlly-Screen-Map.md#r01-points-and-rewards)

**Acceptance**

- Show only the current learner’s points and distinguish base points from bonuses.
- Show an empty state when the mock balance has no awards.
- An early exit leaves awarded base points visible.
- Tier 1 is Laptop and Tier 2 is Vouchers.
- Demo eligibility is visibly mocked; ineligible tiers explain why the mock cannot progress.
- Only an eligible demo tier opens M05.

## M01 AI Hint

**P0 · Local MVP · J1, J2**

**User story** As a learner, I want to ask for an opening or response suggestion, so I can try my own respectful wording.

**Job story** When I don’t know what to say, I want to get a hint for my role, so I can continue the practice in my own words.

**Why** A role-specific prompt reduces hesitation while the learner retains control.

**What** Use curated mock prompts and a dismissible panel. [Design reference](MindAlly-Screen-Map.md#m01-ai-hint)

**Acceptance**

- Available before the first message and later in either round.
- Uses the current fictional case and assigned role.
- It shows a suggestion without sending as the learner.
- Dismiss returns to the valid round and restores focus where possible.
- Decline, Report and Find Support stay available in the relevant panel.
- Expiry or termination dismisses the hint and displays the next state.

## M02 Report

**P0 · Local MVP · J3**

**User story** As a learner, I want to flag a concern during or after practice, so I can have a way to raise it while remaining free to leave.

**Job story** When something in the pair concerns me, I want to submit or cancel a report easily, so I can avoid having to stay in the exchange.

**Why** Reporting is a safety path distinct from exit.

**What** Provide a mock report sheet with an observable result. [Design reference](MindAlly-Screen-Map.md#m02-report)

**Acceptance**

- Report is reachable from a pair or a current reportable outcome.
- The reporting form uses controlled mock categories and visible labels.
- Submit shows a mock acknowledgement and failure offers retry.
- Cancel returns to the valid current screen without changing points.
- Decline remains immediate and requires no report when available.
- No real report, personal details or chat transcript is transmitted in the prototype.

## M03 Moderation states

**P0 · Local MVP · J3, J5**

**User story** As a learner, I want to know why chat is paused and what choices are available, so I can stay in control when a concern comes up.

**Job story** When practice is flagged or interrupted for moderation, I want to see whether it can resume and how to leave, so I can choose my next step without guessing.

**Why** Temporary interventions support safer practice and human review handles lasting action.

**What** Represent the brief’s four levels using controlled synthetic triggers. [Design reference](MindAlly-Screen-Map.md#m03-moderation-states)

**Acceptance**

- Level 1 shows an optional inline cue.
- Level 2 stops the sender until acknowledgement.
- Level 3 blocks both participants’ chat and freezes the shared timer.
- Pause resolves only after the fixture clears it and both choose to continue.
- Level 4 ends the session, clears routine chat and offers Find Support.
- Decline and Report remain reachable where relevant and no lasting restriction is made automatically.

## M04 Connection interrupted

**P0 · Local MVP · J1, J3**

**User story** As a learner, I want to understand what happened if my partner disconnects, so I can resume safely or leave without losing earned points.

**Job story** When a paired session loses a connection, I want to see whether it can be recovered, so I can avoid sending into a disconnected session.

**Why** Network faults should never strand a learner or duplicate rewards.

**What** Show reconnect, resumption and expiry as one state family. [Design reference](MindAlly-Screen-Map.md#m04-connection-interrupted)

**Acceptance**

- Disconnect freezes the active timer and disables send or Ready.
- The status explains that the session is interrupted.
- The same mock seat can recover its role and remaining time within the configured window.
- Reconnection does not duplicate the base award or a role transition.
- Expiry ends the pair, clears chat and preserves earned points.
- Decline and Find Support stay reachable, with Report when a report reference exists.

## M05 Mock redemption

**P1 · Local MVP · J4**

**User story** As a learner, I want to see the mock result of redeeming a tier, so I can understand how rewards would work.

**Job story** When my mock balance qualifies, I want to review the tier before simulating redemption, so I can know what is happening without giving personal details.

**Why** The prototype can demonstrate the promised mechanics using fixtures.

**What** Use a confirmation for simulated redemption, separate from immediate Decline. [Design reference](MindAlly-Screen-Map.md#m05-mock-redemption)

**Acceptance**

- Shows the selected tier and mock eligibility distinctly.
- An eligible fixture can confirm one simulated redemption.
- An ineligible or stale fixture cannot redeem.
- Repeat submission cannot record a second redemption.
- Cancel returns to R01 with the previous state unchanged.
- No real prize, identity, address or payment is requested.

## Later implementation

A real hosted trial needs verified professional records, human report handling and approved retention, a deployment environment and prize fulfilment rules. These are implementation steps for existing requirements. The previously proposed optional course is recorded here only as a skip condition. Consultations and the forum remain outside the current build as previously proposed.
