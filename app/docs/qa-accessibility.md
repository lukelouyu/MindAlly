# MindAlly QA and CS2111 accessibility audit

11 December 2026 · Windows · Chrome · production build with isolated, in-memory servers

The audit used section 6 of the local CS2111 Study Guide and Study Notes as its checklist, with the [WCAG 2.2 recommendation](https://www.w3.org/TR/WCAG22/) as the reference for success criteria. The functional and accessibility suites follow the [Playwright E2E testing](https://github.com/fugazi/test-automation-skills-agents/tree/main/skills/playwright-e2e-testing) and [Playwright accessibility testing](https://github.com/fugazi/test-automation-skills-agents/tree/main/skills/a11y-playwright-testing) workflows.

## Findings and fixes

| Finding and reproduction | CS2111 principle | Fix and verification |
| --- | --- | --- |
| On Home, the amber card tag had a contrast ratio of 2.81:1 against white. In Settings, the profile fact labels measured 4.44:1 against pale green. | Perceivable, WCAG 1.4.3 | Darkened the text. Home and Settings have axe regression scans. |
| With an empty room code, open the dialog by keyboard and press Shift+Tab. The prior focus list counted disabled controls and could leave the dialog. | Operable, WCAG 2.1.1 and 2.4.3 | Excluded disabled and hidden controls, kept the background inert, and returned focus to the opener. The test exercises both directions and Escape. |
| Follow a link to a different learner screen by keyboard. The old link is removed and focus can fall back to the page body. The launch overlay can also obscure early focus. | Operable, WCAG 2.4.3 and 2.4.11 | Moved focus to the destination title and removed the launch overlay when a control receives focus. Strengthened visible focus on support links and urgent actions. |
| With the optional AI feature enabled, the safety check previously said messages were never stored. A report can retain recent delivered messages. | Understandable, accurate feedback about consequences | Updated the safety wording to describe the report behavior. |

## Checks by POUR principle

- **Perceivable.** Axe scans cover Home, Find Support with urgent help expanded, Learning, Solo Practice, the practice access screen, Settings, registration, About, the forum dialog, and live chat. Urgent help was exercised at 320 CSS pixels with doubled text, including action bounds and a 24 × 24 CSS pixel minimum on the checked target.
- **Operable.** Browser tests cover keyboard focus, opening and closing dialogs, focus containment and restoration, launch dismissal, changing the round duration, and access to urgent support when the directory request fails. Solo practice and learning are untimed. Live rounds still use a shared timer and require a separate timing-adjustment review.
- **Understandable.** Browser tests cover invalid room-code instructions, an unavailable directory, incorrect lesson answers, assessment retries, approval gating, and the before-practice check.
- **Robust.** Role-based assertions cover dialog names, form controls, the duration slider's value, expanded state, headings, and the live conversation log. These checks use browser accessibility semantics. NVDA and VoiceOver journeys and real-device checks remain outstanding.

Run `npm run typecheck`, `npm test`, and `npm run test:e2e` from the app directory. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome, or install Chromium for Playwright. The browser suite starts its own pilot and demo servers and uses fictional data.

## Final run

- Type checking and production build passed.
- Server suite passed 227 tests.
- Chrome Playwright suite passed 19 tests. Axe reported no violations in the scanned states after the fixes.
- All 14 load checks passed on scratch data. All 50 rooms completed both rounds with 100 fictional learners and zero errors.
