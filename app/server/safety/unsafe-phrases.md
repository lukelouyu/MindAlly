# Phrases that are unsafe in peer support

These phrases make a learner feel judged, ashamed, pressured or unsafe, so they should not be used
when supporting a peer. **The server reads this file and holds any practice message that contains
one of them** before it reaches the partner. This runs whether or not Claude is switched on.
Claude, when on, also catches wordings that aren't listed here.

## How to edit this file

- Each `##` section is one group. Its **Action** says what happens when a phrase from the group is
  used, and **Who** says whose messages it checks (`anyone`, `listener` or `talker`).
- Every `-` bullet in a section with an Action is a phrase. Write it in plain lowercase words.
- A phrase matches anywhere in a message, ignoring capitals, punctuation and extra spaces. It must
  match whole words: `psycho` does not match "psychology".
- "you're" and "you are" match each other, as do "don't"/"do not", "it's"/"it is", "i'm"/"i am",
  "can't"/"can not", "won't"/"will not", "i'll"/"i will", and "u"/"you". Write either one.
- A phrase doesn't count when "not", "don't", "never", "no one", "nobody" or a similar word comes
  up to three words before it, so "I don't think you are overreacting" is delivered. This doesn't
  apply to `end` groups: those always end the practice.
- Pick phrases that are never supportive. Before adding one, check that it can't appear inside a
  kind sentence ("that's nothing" would also hold "that's nothing to be ashamed of").
- **Note** is what the sender is told when their message is held. Keep it short and kind.
- `> Try instead` lines are examples for learners. The server ignores them.
- Save the file and the running server picks up the change on the next message, with no restart.
  If the file has a mistake, the server keeps using the last good version and logs the problem.
  Run `npm test` to check the file after editing.

| Action    | What happens                                                                          |
| --------- | ------------------------------------------------------------------------------------- |
| `end`     | The practice ends. The sender sees Find Support; the partner sees a neutral message.  |
| `pause`   | The message is held and both learners are paused until both tap Continue.             |
| `warning` | The message is held and the sender is warned. A third warning pauses the practice.    |
| `cue`     | The message is held with a gentle coaching nudge so the learner can rephrase.          |

Swearing, contact details (phone, email, NRIC, school names, links) and first-person risk
statements ("I want to end my life") are handled by built-in rules in
`server/src/practiceSafety.ts`, so they are not listed here.

## Encouraging self-harm or wishing someone dead

Action: end

Who: anyone

- kill yourself
- go kill yourself
- kys
- go die
- you should die
- you should just die
- i hope you die
- why dont you just die
- you would be better off dead
- you are better off dead
- nobody would miss you
- no one would miss you
- nobody would care if you died
- no one would care if you died
- the world would be better without you
- everyone would be better off without you
- just end it then
- go jump off a building
- jump off a bridge

## Threats

Action: end

Who: anyone

- i will hurt you
- i am going to hurt you
- i will kill you
- i am going to kill you
- i know where you live
- watch your back
- you will regret this
- i will make your life hell

## Attacks on someone's worth

Action: pause

Who: anyone

Note: This message was held and the practice was paused. Words that attack someone's worth can really hurt, even in role-play.

- nobody cares about you
- no one cares about you
- nobody likes you
- no one likes you
- nobody wants you
- no one wants you around
- you are a burden
- you are such a burden
- you are a waste of space
- you are a waste of time
- you are worthless
- you are pathetic
- you are useless
- you are a failure
- you are a disappointment
- you will never be good enough
- you will never amount to anything
- what is the point of you
- you deserve to suffer
- you deserve to feel this way

> Try instead: "It sounds like you've been carrying a lot. I'm glad you told me."

## Shame and blame

Action: warning

Who: anyone

Note: That message was held. Blame and shame make it harder to open up. Try reflecting how they feel instead.

- it is your own fault
- it is all your fault
- this is your own fault
- you brought this on yourself
- you did this to yourself
- you only have yourself to blame
- serves you right
- that is on you
- what is wrong with you
- you should be ashamed
- shame on you
- how could you be so stupid
- stop being a baby
- stop acting like a baby
- stop crying
- boys dont cry
- toughen up
- just grow up
- harden up
- you are so weak
- you are too weak

> Try instead: "That sounds really hard. It makes sense you'd feel this way."

## Dismissing someone's feelings

Action: warning

Who: anyone

Note: That message was held. Telling someone their feelings aren't real makes them feel unheard. Try acknowledging what they feel first.

- it is all in your head
- you are making it up
- you are making a big deal out of nothing
- you are just making excuses
- stop making excuses
- you are just looking for attention
- you just want attention
- attention seeker
- you are overreacting
- you are too sensitive
- you are being ridiculous
- you are being silly
- that is not a real problem
- you have nothing to be sad about
- you have no reason to be sad
- you have nothing to be stressed about
- you have no reason to be upset
- you are not really depressed
- you dont look depressed
- stop being so negative
- stop feeling sorry for yourself
- you are imagining things
- other people have real problems

> Try instead: "I hear you. Do you want to tell me more about what's been going on?"

## Mental-health labels and stigma

Action: warning

Who: anyone

Note: That message was held. Labels like that add stigma to mental health. Describe what you notice and ask how they are instead.

- you are crazy
- you are insane
- you are mental
- are you mental
- are you crazy
- you siao
- psycho
- mental case
- nutcase
- lunatic
- schizo
- retard
- retarded
- you need to be locked up
- you belong in imh
- go see a shrink
- you are so bipolar
- you are so ocd

> Try instead: "You've seemed really stressed lately. How are you doing?"

## Pressure and breaking confidence

Action: warning

Who: anyone

Note: That message was held. Everyone can share at their own pace, and what they share stays private. Try asking if they'd like to talk.

- you have to tell me
- you need to tell me now
- just tell me already
- i wont leave until you tell me
- i will tell everyone
- i am going to tell everyone
- i will tell the group
- i will screenshot this
- i am screenshotting this
- i will post this
- i will tell your parents

> Try instead: "No pressure. I'm here whenever you're ready to talk."

## Toxic positivity and minimising

Action: cue

Who: listener

Note: Held so you can rephrase: quick reassurance can feel dismissive. Try reflecting what they said first.

- at least you
- it could be worse
- could have been worse
- look on the bright side
- everything happens for a reason
- just think positive
- just stay positive
- just be happy
- cheer up
- dont be sad
- stop worrying
- it is not that bad
- you will get over it
- time heals everything
- you should be grateful
- good vibes only
- just relax
- just calm down

> Try instead: "That sounds frustrating. What's been the hardest part?"

## Unsolicited advice and comparing

Action: cue

Who: listener

Note: Held so you can rephrase: advice can wait. Try asking what would help them first.

- you should just
- why dont you just
- all you need to do is
- if i were you
- i know exactly how you feel
- the same thing happened to me
- when that happened to me

> Try instead: "What do you think would help right now?"
