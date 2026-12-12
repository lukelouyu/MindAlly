# MindAlly User Guide

<!-- TEAM: All members maintain the introduction and navigation. -->
## Introduction

MindAlly is a mobile web app, which you open in a phone or laptop browser. It helps students practise supporting a friend through short, fictional role-play chats with another learner. It is designed for secondary, pre-university and university students who want to notice when a friend is struggling, listen without judging and point them to real help.

You first complete five short lessons and a knowledge check. You can then pair with another learner, take turns as the **Listener** and the **Talker** in a fictional scenario, and ask for an **AI Hint** when you are stuck. Afterwards you rate each other privately, choose one small real-world step and get an optional check-in a week later. **Find Support** lists professional services in Singapore and is reachable from every screen. MindAlly never asks for your real name, school or phone number.

[Quick Start](#quick-start) · [Screen Conventions](#screen-conventions) ·
[Data and Privacy](#data-and-privacy) · [Features](#features) ·
[For Organisers](#for-organisers) · [Error Handling](#error-handling) ·
[FAQ](#faq) · [Feature Summary](#feature-summary)

> **Not a crisis service.** MindAlly is for practice with fictional situations. If you or someone you know is in danger, call **995** (emergency ambulance) or **999** (police), or call the **SOS 24-hour Careline at 1767**. Find Support lists more options.

<!-- TEAM: All members maintain installation and startup instructions. -->
## Quick Start

This guide describes [MindAlly v0.1](https://github.com/lukelouyu/MindAlly/releases/tag/v0.1), the first release of the
[MindAlly repository](https://github.com/lukelouyu/MindAlly) on 12 December 2026.

**If someone has already started MindAlly for you** (for example, at a workshop), open the address they give you, such as `http://192.168.1.71:5173`, on your phone and skip to step 6.

To run it yourself on a laptop:

1. Install **Node.js 24** or newer. To check which version you have, run `node -v` in a terminal.
2. Download or clone the source from the [MindAlly repository](https://github.com/lukelouyu/MindAlly).
3. Open a terminal (PowerShell on Windows, Terminal on macOS or Linux) in the `app` folder.
4. Run `npm ci` once to install the app's packages.
5. Run `npm run dev`. Keep this terminal open while you use the app.
6. Open <http://localhost:5173> in a browser. To use a phone on the same Wi-Fi, open the **Network** address that the terminal prints.
7. Start with **Foundational learning** on Home. Live practice opens once you pass the knowledge check.

To try live practice on one laptop, open <http://localhost:5173/duo.html>. It shows two phones side by side, **Learner A** and **Learner B**, so you can play both learners. To stop the app, press Ctrl+C in the terminal.

<!-- TEAM: All members maintain the cross-feature conventions. -->
## Screen Conventions

| Convention | What it means |
| --- | --- |
| Back button | The rounded arrow at the top left returns to the previous screen. Your phone's Back button also works. |
| Bottom links | Every practice screen keeps **Decline**, **Report** and **Find Support** at the bottom. |
| Primary button | The dark green full-width button is the main next step on each screen. A faded button is not available yet; the text near it says why. |
| Sheets | Some choices open a panel from the bottom of the screen (a sheet). Tap outside it, or its close button, to dismiss it without changing anything. |
| Aliases | You and your partner appear only under generated aliases, such as **Warm Koala**. You cannot type your own alias. |
| Fictional content | Every role-play is fictional. Leave out real names, schools, phone numbers and events. |
| Sample screens | Examples in this guide use the fictional learners **Kind Kingfisher** and **Warm Koala**. Your aliases, points and times will differ. |

<!-- TEAM: Storage section maintained by the server and accounts owner. -->
## Data and Privacy

**Your identity.** The first time you open MindAlly on a device, it creates an anonymous identity with a random alias. The device keeps a private sign-in token, so MindAlly recognises you the next time. Clearing your browser's site data removes that token; [create an account](#creating-an-account-and-signing-in-create-account) if you want to keep your progress.

**What is saved.** The server keeps your alias, points, completed rounds, lesson and assessment results, practice-session start times (for [limits](#checking-your-practice-limits-settings--practice-limits)), and your chosen real-world step. With an account it also keeps your made-up username, a scrambled (hashed) version of your password and your optional school level.

**What is not saved.** Chat messages stay in the server's memory only and are deleted when the practice ends. Your self-rating and private feedback after practice stay on your device only.

**The one exception: reports.** If you tap [Report](#reporting-and-blocking-a-partner-report), the last 20 messages of that practice are saved with the report so a trained moderator can review it. The transcript is deleted 30 days after the review, or 90 days after the report if it is never reviewed.

**AI processing.** If the organiser has turned on the AI features, the fictional scenario, your role, up to three recent messages and the message you are sending are sent to Claude, an AI model, for safety checks and hints. The safety check on the first practice screen tells you this before you start.

## Features

### Opening the app

Each time you open MindAlly, a short green opening animation plays: the heart logo draws itself and the green slides up into the curved header of Home. Tap anywhere to skip it. It is skipped automatically when the app opens straight on Find Support, and it is reduced to a short fade if your device has **Reduce motion** turned on.

You can add MindAlly to your phone's home screen from the browser's share or menu button (**Add to Home Screen**). It then opens like an app, with the MindAlly icon.

### Using Home

Home is the first screen. From top to bottom it shows:

| Part | What it does |
| --- | --- |
| Green header | Your streak, a greeting with your alias, and the **profile** icon, which opens [Settings](#managing-your-alias-settings). |
| Your points | **Base points**, **Rating bonus** and **Rounds done**. See [Points](#earning-points). |
| Foundational learning | Opens the [lessons and knowledge check](#completing-foundational-learning-foundational-learning). |
| Let's practise | Opens [live practice](#practising-live-with-another-learner-lets-practise). |
| About MindAlly | A short guide to how MindAlly works and who is behind it. |
| Find Support | Opens the [support directory](#finding-professional-support-find-support). |
| Community forum | A preview of a later feature, marked **Later**. Tapping it opens a short note about what is planned. |
| Mindfulness & coping strategies | [Short exercises](#trying-a-coping-strategy) grouped by topic. |
| Check-in card | Appears a week after you choose a [real-world step](#choosing-a-real-world-step). |

**Pull to refresh.** At the top of Home, pull down until the ring fills, then let go. Home reloads your numbers and its content and shows **Updated**. As you scroll down, the greeting shrinks into a slim green bar.

### Completing Foundational learning: `Foundational learning`

Learn the basics before practising with another learner.

1. On Home, tap **Foundational learning**.
2. Open each of the five lessons in turn:
   - Mental health literacy
   - Active listening
   - Empathy without judgement
   - Respecting boundaries
   - Connecting someone to support
3. Each lesson has a short explanation, an example and one question. Choose an answer. A correct answer completes the lesson; a wrong answer shows a hint so you can try again.
4. When all five lessons are done, tap **Take the assessment**.
5. Answer the five questions, read the safety rules and tick the box to agree, then submit.

You pass with **4 or more out of 5**. There is no time limit and no penalty for retrying: return to the lessons and take the assessment again. **Your progress** at the bottom shows your lesson count, your latest score and your completed practice rounds.

The whole course takes about 5 to 10 minutes. The lesson content is draft material that is still awaiting professional review, and the screen says so.

### Trying solo practice

Before live practice, you can try three untimed, fictional scenarios on your own: **Exam stress**, **Feeling left out** and **Asking for space**. Each shows a situation and two possible replies. Choose one to see which is more helpful and a question to reflect on. Nothing is shared with anyone.

### Practising live with another learner: `Let's practise`

Live practice pairs you with another learner for a fictional two-round role-play. In Round 1 you play one role; in Round 2 you swap.

#### Getting ready to practise

If you have not passed Foundational learning yet, **Let's practise** shows **Get ready to practise** instead of pairing. It tracks two steps:

| Step | Shown as |
| --- | --- |
| 1. Lessons | **NEXT** with a progress bar, such as `0 of 5 done`, until all five are complete; then **DONE** with a tick. |
| 2. Assessment | **NEXT** once the lessons are done; **DONE** with your score once you pass. |

The main button changes with your progress: **Start learning**, **Continue lessons**, then **Take the assessment**. **Need to talk to someone now?** at the bottom opens Find Support at any time.

#### Choosing how to pair

| Choice | Options |
| --- | --- |
| How to pair | **Random Mode** pairs you with another learner who is searching with the same round length. **Friend Mode** lets you create a room and share its code with someone you know. |
| Your role | **Listener** (you support your partner) or **Talker** (you play someone who is struggling). This is your role in Round 1. |
| Duration | Drag the dial to choose 5 to 10 minutes per round. In Random Mode, you are only paired with someone who chose the same length. |

Then tap **Find a partner** (Random Mode) or **Create a room for a friend** (Friend Mode). To join a friend's room, choose Friend Mode and enter their 6-character code.

#### Agreeing to the safety check

Before you join, the **Quick safety check** asks you to agree to three promises. Tap each one, then **I agree**:

1. **Keep it fictional.** Leave out real names, schools, numbers and events.
2. **Stop whenever you like.** Tap **Decline** at any moment. Your base points are kept.
3. **Help is one tap away.** Report and Find Support are on every screen.

#### Waiting and the scenario

While MindAlly finds your partner, a spinner shows **Finding a partner**. In Friend Mode, the screen shows your room code; it expires after 15 minutes. Tap **Cancel** to stop waiting.

When you are paired, both of you see the same fictional **scenario**, such as **Waiting for exam results**, and your role in Round 1, with a tip for that role. Chat and the timer start only after **both** of you tap **Ready**.

#### Chatting in a round

The top bar shows the round (`Round 1 of 2`) and the time left, such as `04:24`. Both devices show the same countdown. Below it, a progress strip shows **Scenario**, **Round 1**, **Swap**, **Round 2** and **Debrief**.

Type a message in the box at the bottom and tap the arrow to send it. Your messages appear on the right in green; your partner's appear on the left under their alias.

Every message is checked before your partner sees it:

| What you send | What happens |
| --- | --- |
| An ordinary supportive or in-character message | Delivered. |
| A phone number, email address or other personal detail | Held. Only you see a note asking you to keep it fictional. |
| An unkind or dismissive phrase | Held or delivered with a private coaching note, depending on the phrase. |
| A message suggesting someone may be in distress | The practice **pauses** for both of you. See [Pauses and endings](#pauses-and-endings). |
| A message suggesting serious risk | The practice **ends**. See [Pauses and endings](#pauses-and-endings). |

#### Getting an AI Hint

If you are stuck, tap **Get a hint** in the **HINT** card. Only you see the hint. It contains:

- one short coaching tip that names the listening skill it uses, such as *reflect* or *affirm*; and
- one suggested reply that answers your partner's latest message.

Tap **Use hint** to place the reply in your message box, where you can edit it before sending, or ignore it. The card says whether the hint came from Claude or from MindAlly's reviewed hints, which are used when AI is off or unavailable.

If your partner asks about getting help, the Listener's hint also lists up to two services from Find Support, with an **Open Find Support** button.

#### Swapping roles and Round 2

When the Round 1 timer ends, the **Swap** screen shows your new role. Tap **Ready** again; Round 2 starts when both of you are ready.

#### Pauses and endings

| Event | What you see |
| --- | --- |
| **Pause** | The timer stops for both learners and the message is held. Only the sender sees a private support prompt. Practice resumes only when **both** learners tap **Continue practice**. |
| **Serious-risk message** | The practice ends for both. The sender sees a prompt to open Find Support; the partner sees a neutral message. Base points are kept. |
| **Severe conduct** | The practice ends, and the sender cannot start live practice for one hour. A moderator receives a record without the message text. See [Requesting a review](#requesting-a-review-of-a-practice-hold). |
| **Decline** | Either learner can tap the red **Decline** at any time. The practice ends for both; base points are kept. |
| **Disconnection** | If either learner loses their connection or leaves the practice screen, the practice ends for both. |

#### Rating each other in the debrief

After Round 2, the private **debrief** asks two questions:

- **How supported your partner made you feel** (1 to 5 stars). This adds **twice the stars** to your partner's rating bonus. They never see the number or who gave it.
- **How you think you did** (1 to 5 stars), with optional written feedback. These stay on your device only, as a private journal, and are never sent.

### Choosing a real-world step

After the debrief, you can choose one small, voluntary step to try this week:

- Check in privately with someone who seems off, if the moment feels right.
- Invite a quieter friend to the next meal or meeting, and let them say no.
- Share a Find Support option with someone who asks for it.

Or choose **Not this week**. You can have one open step at a time; if you already have one, this screen is skipped.

Seven days later, a **check-in card** on Home asks how it went: **Yes, I did it**, **I tried, but it was hard**, **No opportunity came up** or **Skip**. Every answer is a fixed choice. No names or details are collected.

### Earning points

| Points | How you earn them |
| --- | --- |
| Base points | **60** when Round 1 of a practice starts, for both learners. You keep them even if either learner declines later. |
| Rating bonus | **2 × the stars** your partner gives you in the debrief (up to 10 per practice). Ratings only add points; they never take any away. |
| Rounds done | +1 for each round whose timer runs out. Declined, ended or disconnected rounds do not count. |

**Streak.** Your streak counts the consecutive days, in Singapore time, on which you completed at least one round.

### Reporting and blocking a partner: `Report`

1. During practice, tap **Report** at the bottom.
2. Choose a reason:
   - Something unsafe or upsetting was said
   - Someone shared or asked for real personal details
   - My partner isn't taking part in the role-play
   - Something else, or a bug
3. Optionally tick **Block this practice partner**, so you are never paired with them again.
4. Tap the send button.

The last 20 messages are saved with the report for a moderator (see [Data and Privacy](#data-and-privacy)). You can undo a block later in **Settings → Practice safety**.

### Finding professional support: `Find Support`

Find Support works without an account or a passed course and never waits for anything to load first.

1. **Get urgent help** is always the first bar. Tap it for the 24-hour lines.
2. Use the four filter chips (such as **I am a…**) to narrow the list. Each opens a sheet of choices. If your account has a school level, **I am a…** starts with it.
3. Tap a result card to open the service's official page. Tap its round share icon to share the service with a friend.

During practice, Find Support opens as a sheet over the chat, so your practice is not lost.

### Trying a coping strategy

At the bottom of Home, **Mindfulness & coping strategies** groups short exercises by topic, such as **Managing exam-related stress**. Tap a topic, swipe through its cards and tap a card to read the full exercise.

### Managing your alias: `Settings`

Tap the profile icon at the top right of Home to open **Settings**.

| Section | What you can do |
| --- | --- |
| Alias | See your alias and tap **New alias** to get another generated one. Your points, rounds and streak stay the same. |
| Your numbers | See when you started practising, your streak and your rounds. |
| Practice safety | See and undo partner blocks, and [request a review](#requesting-a-review-of-a-practice-hold) of a practice hold. |
| Practice limits | See how many sessions you have left. See [below](#checking-your-practice-limits-settings--practice-limits). |
| Account | [Create an account, sign in](#creating-an-account-and-signing-in-create-account), edit your username and school level, change your password or sign out. |

### Checking your practice limits: `Settings → Practice limits`

To keep practice healthy and points fair, you can start at most **5** live sessions in any **5 hours**, and at most **2** of those in Friend Mode. A session counts when Round 1 starts.

**Practice limits** shows two bars:

| Bar | Shows |
| --- | --- |
| 5-hour limit | Sessions left, such as `4 of 5 left`, and the percentage left. |
| Friend Mode | Friend Mode sessions left, such as `1 of 2 left`, and the percentage left. |

Each bar has its own countdown, such as `Resets: 4 hours 12 minutes left`. That is when the oldest counted session leaves the 5-hour window and frees a slot. Before your first session, it reads `Resets: 5 hours after your first session`. A bar turns red when nothing is left; the Pairing screen then explains why you cannot start.

### Creating an account and signing in: `Create account`

An account is optional. It keeps your points, rounds and streak if you change device or clear your browser.

**To create one:** open Settings and tap **Create account**.

| Field | Rules |
| --- | --- |
| Username | 3 to 20 letters, numbers or `_`, starting with a letter. Make one up; do not use your real name. Letter case is ignored. |
| Password | 8 to 128 characters, not containing your username. Tap **Show** to check what you typed. |
| School level | Optional: Secondary, JC / MI, Poly / ITE, University or Working adult. It presets Find Support's **I am a…** filter. |

Your existing progress moves into the account unchanged.

**To sign in on another device:** tap **I already have an account**, then enter your username and password. If that device had its own guest progress, a warning says it will stay behind.

**To change your password:** Settings → **Change password**. Other devices are signed out.

**To sign out:** Settings → **Sign out**, then confirm. The device starts as a new guest.

> **There is no password reset by email,** because MindAlly does not collect email addresses. If you forget your password, ask your organiser; an admin can set a temporary password, which you then replace.

### Requesting a review of a practice hold

If a severe-conduct rule ended your practice and placed a one-hour hold, **Settings → Practice safety** shows **Request a review** when the hold is eligible. The request goes to a moderator's queue. The hold still ends on its own timer.

<!-- TEAM: Organiser pages maintained by the moderation and admin owner. -->
## For Organisers

These pages are for trained staff. No learner screen links to them, and both are switched off until a key is configured. Setup steps are in the [Developer Guide](DeveloperGuide.md#configuration).

| Page | Address | What it does |
| --- | --- | --- |
| Moderator console | `/moderator.html` | Lists open reports oldest first. Open one to read the reason, aliases and transcript, then **Mark reviewed** with one outcome. A report can be reviewed only once. |
| Account tracker | `/admin.html` | Search accounts; correct a username or school level; set a temporary password (shown once); lock, unlock or delete an account; view the audit log and pilot impact figures. |

Report outcomes are records only: the app does not warn or block a learner by itself. Follow your institution's escalation pathway outside the app for any safety concern.

<!-- TEAM: Each row maintained by the owner of the feature it describes. -->
## Error Handling

| You see | What it means | What to do |
| --- | --- | --- |
| **Something went wrong (error 500). Please try again.** on Home | The app cannot reach the server, or the server stopped. | Tap **Try again**. If you run the app yourself, check the terminal for errors and restart `npm run dev`. |
| **Get ready to practise** instead of Pairing | You have not passed Foundational learning yet. | Finish the lessons and pass the assessment. |
| A red message under the Pairing buttons | A [practice limit](#checking-your-practice-limits-settings--practice-limits) or a practice hold stops a new session. | Read the message. Check **Settings → Practice limits** for when a slot frees up. |
| **This identity already has a practice room.** | This device is already waiting or practising in another tab or phone. | Close the other tab, or wait for that practice to end. |
| **That username and password don't match.** | The username or password is wrong. | Check both. After 5 wrong tries, sign-in for that username is locked for 15 minutes. |
| **This account is locked.** | An admin has locked the account. | Contact your organiser. |
| The room code is not accepted | The code is wrong, has expired (15 minutes) or the room is full. | Ask your friend to create a new room. |
| The timer stopped and the chat is greyed out | The practice is [paused](#pauses-and-endings). | Read the prompt, then tap **Continue practice** when you are ready. Your partner must also continue. |

## FAQ

**Do I need an account?** No. You can learn and practise as a guest. An account only keeps your progress across devices.

**Can my partner see my username?** No. Partners and moderators only ever see your alias.

**Are my chats saved?** No, unless someone taps Report. Then the last 20 messages are kept for a moderator and deleted within 30 to 90 days.

**Why does Random Mode keep waiting?** It only pairs learners who are both searching, with the same round length. Ask a friend to use Friend Mode, or try again later.

**Why didn't my round count?** A round counts only when its timer runs out. A declined, ended or disconnected round does not count, although base points are kept.

**Is the AI Hint always right?** No. It is a suggestion you can edit or ignore. The lessons are the guide; the hint is a nudge.

**Can I use MindAlly in a real crisis?** No. It is for practice with fictional situations. Use **Get urgent help** in Find Support, or call 995 or the SOS 24-hour Careline at 1767.

**Why does my alias change between browsers?** Each browser has its own anonymous identity. Sign in to your account to use the same identity everywhere.

## Feature Summary

| Feature | Where | Purpose |
| --- | --- | --- |
| Home | Opens first | Points, streak, links to every feature |
| Foundational learning | Home → **Foundational learning** | Five lessons and a knowledge check (pass 4/5) |
| Solo practice | Foundational learning | Three untimed fictional scenarios |
| Live practice | Home → **Let's practise** | Two-round role-play: Random or Friend Mode, 5–10 minutes per round |
| Safety check | Before pairing | Agree to three practice promises |
| AI Hint | During a round → **Get a hint** | One coaching tip and one editable reply |
| Decline | Practice → **Decline** | End the practice at any time, keeping base points |
| Report / Block | Practice → **Report** | Send a report to moderators; optionally block the partner |
| Debrief | After Round 2 | Rate your partner privately; keep a private self-note |
| Real-world step | After the debrief | Choose one voluntary step; check in after 7 days |
| Find Support | Home, every practice screen | Urgent lines and filtered professional services |
| Coping strategies | Home, bottom | Short exercises by topic |
| Settings | Home → profile icon | Alias, practice safety, practice limits, account |
| Practice limits | Settings | Sessions left and reset countdowns |
| Accounts | Settings → **Create account** / **I already have an account** | Keep progress across devices |
| Moderator console | `/moderator.html` (staff) | Review reports |
| Account tracker | `/admin.html` (staff) | Correct, lock, reset or delete accounts |
