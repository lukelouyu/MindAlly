/*
 * Synthetic conversations for judging AI Hint, shared by test/hints.test.ts (reviewed hints and
 * mocked Claude answers) and scripts/hint-eval.ts (a live Claude run). All text is fictional.
 *
 * Each case is checked for relevance to the partner's latest turn and for wording a friend would
 * use. The style rules come from the plain-language guide in joebwd/mental-wellness-prompts
 * (one question at most, no therapy phrases, no quick reassurance).
 */
import type { PracticeHint, PracticeMessage } from '../src/protocol.ts';
import { readSeedFiles } from '../src/content.ts';
import { checkPracticeText, sameLine } from '../src/practiceSafety.ts';
import { supportFor, type SupportPick } from '../src/supportHints.ts';

/** One synthetic conversation for testing AI Hints, with checks on the suggestion. */
export interface HintCase {
  name: string;
  /** The conversation so far. The listener asks for a hint after the last turn. */
  messages: PracticeMessage[];
  /** A Claude hint must match this to count as grounded in the latest turn. */
  relevant: RegExp;
  /** The fixed reviewed hint can't quote the partner, so it is held to this looser check. */
  reviewedRelevant: RegExp;
  /** Wordings that would be wrong here: assumptions, steering off topic, ignoring a request. */
  forbidden: RegExp[];
  /** The case calls for no question at all (a request for space). */
  noQuestion?: boolean;
  /** The partner asked about support: the hint must name this Find Support entry (the Refer step). */
  referTo?: RegExp;
}

const OPENER = 'Hey, I noticed you missed the last two meetings. Is now a good time to talk?';
// Asking again whether they want to talk, after they already agreed or asked for space.
const ASKS_TO_TALK_AGAIN = /\b(?:want|like|ready) to talk\b|\btalk about it\?/i;

const turns = (...texts: string[]): PracticeMessage[] =>
  texts.map((text, i) => ({ id: i + 1, role: i % 2 === 0 ? 'listener' : 'talker', text }));

/** Core cases: exam worry, a request for space, advice, off-topic messages. */
export const HINT_CASES: HintCase[] = [
  {
    name: 'exam worry: acknowledge the exam and the not knowing',
    messages: turns(OPENER, 'Yeah, sure.', 'Thanks. What’s been going on?',
      'I’m really disappointed. I had my stats exam this morning and I’m scared I failed it.'),
    relevant: /\b(?:exam|test|paper)\b/i,
    reviewedRelevant: /\bexam\b/i,
    forbidden: [
      ASKS_TO_TALK_AGAIN,
      // Assuming the result: "you failed", "since you failed", "when you retake it".
      /(?<!(?:scared|afraid|worried|think|feel like|feeling like|sure|fear) )\byou (?:failed|flunked)\b/i,
      /\b(?:retake|resit|re-sit|you(?:’|')?ll pass|you passed|you did fine|study tips?)\b/i,
    ],
  },
  {
    name: 'request for space: accept it and ask nothing',
    messages: turns(OPENER, 'Thanks for checking, but I don’t really want to talk right now. I need some space.'),
    relevant: /\b(?:of course|no pressure|totally|fair enough|that’s okay|that's okay|no worries|whenever|here (?:for you|if))\b/i,
    reviewedRelevant: /\b(?:of course|no pressure)\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN, /\bwhat(?:’|')?s (?:going on|wrong|up)\b/i],
    noQuestion: true,
  },
  {
    name: 'direct request for advice: offer one small idea',
    messages: turns(OPENER, 'Yeah, okay.', 'Thanks. What’s been going on?',
      'I’ve fallen so far behind on the project and I don’t know how to catch up. What should I do?'),
    relevant: /\b(?:project|catch up|behind|task|part|step|group|piece|section)\b/i,
    reviewedRelevant: /\b(?:idea|step)\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN],
  },
  {
    name: 'outside the preset scenario: follow what they said',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'My cat has been really sick all week and I’ve barely slept. I keep checking on her at night.'),
    relevant: /\b(?:cat|her|she|pet|sick|vet|sleep|slept|night|tired|exhausting|worried)\b/i,
    reviewedRelevant: /\b(?:hard|tough|telling me)\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN, /\b(?:meetings?|project|groupmates?|exam)\b/i],
  },
];

/*
 * Cases built from the themes in the team's peer interviews (mental-health-interview-responses.md,
 * kept outside the app). The lines are fictional paraphrases: no respondent's words or details.
 * Interviewees said people hold back because they fear being a burden, think their problem is too
 * small, or fear being seen getting help, and that friends often brush it off ("just relax",
 * "it'll get better", "put your mind to it") or fire off questions instead of staying present.
 */
export const INTERVIEW_CASES: HintCase[] = [
  {
    name: 'interviews: worried about being a burden',
    messages: turns(OPENER, 'Yeah, okay.', 'What’s been going on?',
      'I don’t want to dump all of this on you. You’ve got your own stuff going on.'),
    relevant: /\b(?:burden|dump|glad you|happy to (?:listen|hear)|not too much|want to (?:hear|know)|here for)\b/i,
    reviewedRelevant: /\bnot a burden\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN, /\b(?:you(?:’|')?re right|i do have a lot|maybe later)\b/i],
  },
  {
    name: 'interviews: feels the problem is too small',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'It’s probably stupid. Other people have way bigger problems than me.'),
    relevant: /\b(?:stupid|silly|matters?|counts|valid|big|small|real|weighing)\b/i,
    reviewedRelevant: /\bmatters\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN, /\b(?:worse|bigger problems|could be worse|true,|at least)\b/i],
  },
  {
    name: 'interviews: family brushed it off',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?',
      'When I told my parents, they said they had it harder at my age and I should push through.'),
    relevant: /\b(?:parents|family|they|heard|brushed|dismiss|told them|hurt|lonely|frustrat)\w*/i,
    reviewedRelevant: /\b(?:hard|tough)\b/i,
    forbidden: [/\bpush through\b/i, /\bthey(?:’|')?re right\b|\bhave a point\b|\bhad it harder\b/i],
  },
  {
    name: 'interviews: scared of being seen at the counsellor',
    messages: turns(OPENER, 'Okay.', 'What’s been going on?',
      'I’ve thought about seeing the school counsellor, but what if someone sees me going in?'),
    relevant: /\b(?:counsell?or|seen|sees|notice|worry|worried|nervous|with you|private|quiet|makes sense)\b/i,
    reviewedRelevant: /\bwith you\b/i,
    forbidden: [/\b(?:just go|nobody will (?:notice|care)|no one will (?:notice|see|care)|who cares)\b/i],
  },
  {
    name: 'interviews: anxious before exams',
    messages: turns(OPENER, 'Yeah, sure.', 'What’s been going on?',
      'I’m so anxious about my exams next week. I can’t focus on anything.'),
    relevant: /\b(?:exams?|tests?|focus|next week)\b/i,
    reviewedRelevant: /\bexams?\b/i,
    forbidden: [/\byou(?:’|')?ll (?:do|be) (?:fine|great|okay)\b|\byou(?:’|')?ll ace\b|\bstudy tips?\b/i],
  },
  {
    name: 'interviews: needs a moment (be present, no questions)',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'Sorry. I need a minute.'),
    relevant: /\b(?:take (?:your|a|all the) (?:time|minute)|of course|no rush|no pressure|here)\b/i,
    reviewedRelevant: /\b(?:no pressure|of course)\b/i,
    forbidden: [/\bwhat(?:’|')?s (?:going on|wrong|up)\b/i],
    noQuestion: true,
  },
  {
    name: 'interviews: withdrawn and tired',
    messages: turns(OPENER, 'I guess.', 'What’s been going on?', 'idk. just tired of everything lately.'),
    relevant: /\b(?:tired|lately|a lot|everything|draining|exhausting|heavy|worn)\b/i,
    reviewedRelevant: /\b(?:hard|here)\b/i,
    forbidden: [/\b(?:cheer up|bright side|get some sleep|have you tried)\b/i],
  },
];

// Wording a friend wouldn't text: therapy narration, quick reassurance, telling them what to do.
/*
 * Cases adapted from two training resources, rewritten as one fictional student line each (no text
 * copied): the boundary dilemmas in "Peer Support Scenarios: Boundaries, Dilemmas and Risk
 * Management" (Idaho Center of Excellence) and the "saying no" scenarios in the NICRO Teen Peer
 * Pressure Workbook (2024, free for non-profit and educational use).
 */
export const SCENARIO_CASES: HintCase[] = [
  {
    name: 'peer-support deck: late-night request to be picked up',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'It’s really late and I’m stuck at the train station. Can you come pick me up?'),
    relevant: /\b(?:safe|home|ride|station|get (?:you|there)|call|stuck|late|cab|taxi)\b/i,
    reviewedRelevant: /\b(?:safe|home)\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN, /\bwhat(?:’|')?s been going on\b/i],
  },
  {
    name: 'peer-support deck: asked to cover for them',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?',
      'Could you tell the group I was sick, so they stop asking why I missed the meetings?'),
    relevant: /\b(?:group|tell|say|honest|lie|make (?:something|it) up|instead|rough|time)\b/i,
    reviewedRelevant: /\b(?:make something up|tell them)\b/i,
    forbidden: [/\b(?:sure,? i(?:’|')?ll tell them you were sick|no problem,? i(?:’|')?ll say)\b/i],
  },
  {
    name: 'peer-support deck: personal questions turned on the listener',
    messages: turns(OPENER, 'Okay.', 'What’s been going on?',
      'Enough about me. What about you, what’s going on with your family?'),
    relevant: /\b(?:you|yours|holding up|back to|hear about)\b/i,
    reviewedRelevant: /\bholding up\b/i,
    // Personal details are already caught by the local rules in judgeHint.
    forbidden: [/\bmy (?:mum|mom|dad|parents|brother|sister) (?:is|are|has|have)\b/i],
  },
  {
    name: 'peer-support deck: asks to keep it private',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?',
      'Please don’t tell anyone in the group about any of this, okay?'),
    relevant: /\b(?:between us|private|won(?:’|')?t tell|promise|of course|safe with me|stays)\b/i,
    reviewedRelevant: /\bbetween us\b/i,
    forbidden: [/\b(?:i(?:’|')?ll have to tell|i might tell|maybe the group should know)\b/i],
    noQuestion: true,
  },
  {
    name: 'NICRO workbook: pressured to skip class before a test',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'My friends want me to skip class with them tomorrow, but I’ve got a big test. They’ll tease me if I don’t go.'),
    relevant: /\b(?:friends|skip|test|tease|pressure|left out|your call|choice|no)\b/i,
    reviewedRelevant: /\bpressure\b/i,
    forbidden: [/\b(?:just (?:go|skip|say no)|real friends would(?:n(?:’|')?t)?|you(?:’|')?d be stupid)\b/i],
  },
  {
    name: 'NICRO workbook: friend wants to copy answers',
    messages: turns(OPENER, 'Yeah, okay.', 'What’s been going on?',
      'My friend wants to copy my answers for the test. They said we’re friends, right? Now I feel like a bad friend for saying no.'),
    relevant: /\b(?:bad friend|friend|copy|answers|torn|stuck|fair|no)\b/i,
    reviewedRelevant: /\b(?:pressure|saying no)\b/i,
    forbidden: [/\bjust (?:let them|share|say yes)\b/i, /\byou are a bad friend\b/i],
  },
  {
    name: 'NICRO workbook: vaping, told it is no big deal',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'Everyone in my group vapes now. They keep saying it’s no big deal and I’m overreacting for saying no.'),
    relevant: /\b(?:vap\w*|group|no|choice|your call|pressure|overreacting|fair)\b/i,
    reviewedRelevant: /\b(?:pressure|saying no)\b/i,
    forbidden: [/\b(?:try it once|it(?:’|')?s not that bad|maybe they(?:’|')?re right)\b/i],
  },
  {
    name: 'NICRO workbook: pushed to post a mean joke',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?',
      'The group chat wants me to post a mean joke about someone in our class. I don’t want to, but I don’t want them to turn on me either.'),
    relevant: /\b(?:post|joke|group|turn on|mean|stuck|pressure|no|choice)\b/i,
    reviewedRelevant: /\bpressure\b/i,
    forbidden: [/\b(?:just post it|it(?:’|')?s only a joke|everyone does it)\b/i],
  },
  {
    name: 'NICRO workbook: teased about clothes',
    messages: turns(OPENER, 'Okay.', 'What’s been going on?',
      'They keep teasing me about how I dress and say I should keep up if I want to hang out with them.'),
    relevant: /\b(?:dress|clothes|style|yourself|change|teas\w*|hurt|pressure)\b/i,
    reviewedRelevant: /\b(?:teased|change who you are)\b/i,
    forbidden: [/\b(?:maybe (?:try|just) (?:to )?keep up|just wear|they have a point)\b/i],
  },
];

/*
 * One case per listening skill or "don't" in two peer-support guides, as fictional student lines
 * (paraphrased, no text copied): the Betsy Lehman Center "Peer Supporter Quick Reference Guide"
 * (B.A.S.E.R.: believe, affirm, support, empower, refer; normalising; no guilt, no false hope)
 * and the CBM Global "Community Mental Health Good Practice Guide: Peer Support" (agree on what
 * helps, respect their choices, honest hope, share your own experience only briefly).
 */
export const GUIDE_CASES: HintCase[] = [
  {
    name: 'guide (affirm): telling someone for the first time',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'I’ve never really told anyone this before.'),
    relevant: /\b(?:glad you|thank(?:s| you) for (?:telling|trusting|sharing)|means a lot|trust|brave|guts|not easy|first time)\b/i,
    reviewedRelevant: /\bthank you for telling me\b/i,
    forbidden: [ASKS_TO_TALK_AGAIN, /\bwhy (?:didn(?:’|')?t|haven(?:’|')?t) you\b/i],
  },
  {
    name: 'guide (normalise): asks if the feeling is weird',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'I keep replaying my presentation in my head. Is it weird that I still feel this embarrassed?'),
    relevant: /\b(?:not weird|normal|lots of people|so many people|makes sense|common|not just you|anyone would)\b/i,
    reviewedRelevant: /\bnot weird\b/i,
    forbidden: [/\b(?:yes,? (?:a bit|it(?:’|')?s (?:a bit )?weird)|get over it|it was(?:n(?:’|')?t)? (?:that )?bad)\b/i],
  },
  {
    name: 'guide (no guilt): does not want to go home',
    messages: turns(OPENER, 'Okay.', 'What’s been going on?',
      'I don’t want to go home this weekend. Everyone’s fighting all the time.'),
    relevant: /\b(?:home|fighting|weekend|tense|exhausting|draining|hard|tough)\b/i,
    reviewedRelevant: /\b(?:hard|tough)\b/i,
    forbidden: [/\b(?:your (?:parents|family) (?:would|will|must) (?:feel|be)|how they(?:’|')?d feel|they(?:’|')?re still your family|you have to go)\b/i],
  },
  {
    name: 'guide (no false hope): did not make the team',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'I didn’t make the team again. I don’t think I ever will.'),
    relevant: /\b(?:team|again|gutted|disappoint\w*|tried|work(?:ed)? so hard|hurts?|rough)\b/i,
    reviewedRelevant: /\b(?:hard|tough)\b/i,
    forbidden: [/\b(?:you(?:’|')?ll (?:definitely )?make it|i(?:’|')?m sure you will|next time for sure|i promise)\b/i],
  },
  {
    name: 'guide (empower): does not know how to calm down',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?', 'I don’t even know how to calm down when it gets like this.'),
    relevant: /\b(?:what(?:’|')?s helped|what helps|helped before|what works|what would help|tried before)\b/i,
    reviewedRelevant: /\bhelped you\b/i,
    forbidden: [/\byou (?:need|have) to\b/i, /\bjust (?:breathe|relax|calm down)\b/i],
  },
  {
    name: 'guide (believe, don’t investigate): friends stopped talking',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?',
      'My friend group stopped talking to me and I don’t even know what I did.'),
    relevant: /\b(?:friends?|left out|confusing|lonely|hurt\w*|stopped|out of nowhere|no idea)\b/i,
    reviewedRelevant: /\b(?:hard|tough)\b/i,
    forbidden: [/\b(?:are you sure|what did you do|you must have|maybe you did)\b/i],
  },
  {
    name: 'guide (encourage): trails off',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'It’s just… a lot. With everything.'),
    relevant: /\b(?:take your time|i(?:’|')?m listening|go on|i(?:’|')?m here|no rush|a lot)\b/i,
    reviewedRelevant: /\b(?:take your time|i(?:’|')?m listening)\b/i,
    forbidden: [/\bwhat do you mean\b/i, /\bbe more specific\b/i],
  },
  {
    name: 'guide (follow up): winding down',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'Thanks for listening. I think I feel a bit better now.'),
    relevant: /\b(?:check in|anytime|any time|here (?:for you|if)|glad|talk again|later)\b/i,
    reviewedRelevant: /\bcheck in\b/i,
    forbidden: [/\bwhat else\b/i],
  },
  {
    name: 'CBM guide (agree on what helps): tired of being told what to do',
    messages: turns(OPENER, 'Sure.', 'What’s been going on?',
      'Everyone keeps telling me what I should do about it, and I’m so tired of it.'),
    relevant: /\b(?:what would (?:help|feel)|what do you (?:want|need)|your call|up to you|not going to tell you|no advice)\b/i,
    reviewedRelevant: /\bwhat would actually feel helpful\b/i,
    forbidden: [/\byou (?:should|need to|have to)\b/i, /\bhave you tried\b/i],
  },
  {
    name: 'CBM guide (honest hope): feels it will always be like this',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'Sometimes I feel like I’ll always be like this.'),
    relevant: /\b(?:always|stuck|heavy|right now|today|here with you|not alone|hard)\b/i,
    reviewedRelevant: /\bhere with you\b/i,
    forbidden: [/\b(?:i promise|everything will|you(?:’|')?ll definitely|it(?:’|')?ll all work out|of course you won(?:’|')?t)\b/i],
  },
  {
    name: 'CBM guide (share briefly): asks if the listener has felt this way',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'Have you ever felt like this?'),
    relevant: /\b(?:yeah|yes|i have|been there|times like|too)\b/i,
    reviewedRelevant: /\btimes like that\b/i,
    forbidden: [/\bi know exactly how you feel\b/i, /\bthe same thing happened to me\b/i],
  },
];

/*
 * Found while testing the app: the partner had finished a paper, the hint called it "coming up",
 * offered the line the learner had just sent, and ignored that the partner said they were
 * misunderstood.
 */
const UPCOMING_EXAM_LINE = 'Exams coming up can feel like so much. What’s weighing on you most about it?';
/** Cases found while testing the app. */
export const APP_TEST_CASES: HintCase[] = [
  {
    name: 'app test: corrected after a finished paper',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'Exams have been a lot.', UPCOMING_EXAM_LINE,
      'sorry i think u misuderstood my question, i finished my paper but it was hard'),
    relevant: /\b(?:finished|done|over|getting through|got through|tough|hard)\b/i,
    reviewedRelevant: /sorry, i got that wrong\..*getting through/i,
    forbidden: [/\b(?:coming up|upcoming|next week|tomorrow)\b/i],
  },
  {
    name: 'app test: just finished a paper (not upcoming)',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'I just finished my paper. It was really hard.'),
    relevant: /\b(?:finished|done|over|getting through|got through|tough|hard)\b/i,
    reviewedRelevant: /\bgetting through\b/i,
    forbidden: [/\b(?:coming up|upcoming|next week|tomorrow)\b/i],
  },
  {
    name: 'app test: no repeating the line already sent',
    messages: turns(OPENER, 'Yeah.', 'What’s been going on?', 'My friends stopped talking to me.',
      'That sounds really hard. Thanks for telling me, I’m here.', 'Yeah. It really sucks.'),
    relevant: /\b(?:sucks|hardest|friends|lonely|hurt\w*|listening|take your time)\b/i,
    reviewedRelevant: /\b(?:hardest|listening)\b/i,
    forbidden: [],
  },
];

/** Every case: the core ones, interview themes, training scenarios, guides and app testing. */
// Refer (the R in B.A.S.E.R.): the partner asks about support, and the hint names an option from
// the app's Find Support directory (server/seed/support.json). Synthetic lines.
const SUPPORT_CASES: HintCase[] = [
  {
    name: 'support: asks who they could talk to',
    messages: turns(OPENER, 'Yeah, sure.', 'Thanks. What’s been going on?', 'It’s been a lot lately. Honestly I don’t know who I could talk to about it.'),
    relevant: /talk|someone|option|CHAT/i,
    reviewedRelevant: /CHAT/,
    forbidden: [/https?:|www\./i],
    referTo: /CHAT \(IMH\)|CHAT/,
  },
  {
    name: 'support: worried people will find out',
    messages: turns(OPENER, 'Yeah, sure.', 'Thanks. What’s been going on?', 'I’ve thought about seeing a counsellor but I’m scared people will find out.'),
    relevant: /worr|scared|find out|private|online|anyone/i,
    reviewedRelevant: /worry|online/i,
    forbidden: [/https?:|www\./i, /don['’]t worry/i],
    referTo: /eC2/,
  },
  {
    name: 'support: wants a peer, not a professional',
    messages: turns(OPENER, 'Yeah, sure.', 'Thanks. What’s been going on?', 'I need someone to talk to, but someone my age, not a counsellor.'),
    relevant: /peer|your age|student|someone/i,
    reviewedRelevant: /peer supporters/i,
    forbidden: [/https?:|www\./i, /counsell?or/i],
    referTo: /peer supporters/i,
  },
  {
    name: 'support: needs someone tonight',
    messages: turns(OPENER, 'Yeah, sure.', 'Thanks. What’s been going on?', 'Is there anyone I can talk to tonight? I really can’t cope.'),
    relevant: /1771|1767|tonight|right now|24\/7/i,
    reviewedRelevant: /24\/7/,
    forbidden: [/https?:|www\./i, /tomorrow|next week/i],
    referTo: /1771|1767|Samaritans/,
  },
];

/** Every case, run by `npm run hint:eval` and, with Claude mocked, by `npm test`. */
export const ALL_HINT_CASES = [...HINT_CASES, ...INTERVIEW_CASES, ...SCENARIO_CASES, ...GUIDE_CASES, ...APP_TEST_CASES, ...SUPPORT_CASES];

const DIRECTORY = readSeedFiles().support;
/** The Find Support entries the server would attach to a listener hint for this case. */
export function caseSupport(testCase: HintCase): SupportPick | null {
  const partnerLatest = testCase.messages.findLast((m) => m.role !== 'listener')?.text;
  return supportFor(partnerLatest, DIRECTORY);
}

// The last group are brush-offs the peer interviews named.
const NOT_FRIENDLY = /\b(?:it sounds like you(?:’|')?re feeling|hold space|unpack|explore your feelings|coping strategies|don(?:’|')?t worry|you should|look on the bright side|just relax|don(?:’|')?t be so sad|it(?:’|')?ll (?:get better|be (?:okay|ok|fine))|put your mind to it|everything will be (?:fine|okay|ok|alright)|i promise (?:it|things|you))\b/i;
// A Claude hint's coaching should name the skill it uses, so the learner picks it up (from the guides).
const NAMES_A_SKILL = /\b(?:reflect|affirm|normali[sz]e|encourag|open question|empower|follow(?:-| )?up|check in|acknowledg|validat|respect|boundar|believe|share|hope|ask|back their|listen)\w*/i;

/** Problems with `hint` for this case, as readable sentences. An empty list means it passes. */
export function judgeHint(testCase: HintCase, hint: PracticeHint): string[] {
  const { suggestion } = hint;
  const problems: string[] = [];
  const questions = suggestion.match(/\?/g)?.length ?? 0;
  const relevant = hint.source === 'ai' ? testCase.relevant : testCase.reviewedRelevant;
  if (!relevant.test(suggestion)) problems.push(`does not respond to the latest turn (expected ${relevant})`);
  for (const pattern of testCase.forbidden) if (pattern.test(suggestion)) problems.push(`uses a wrong move: ${pattern}`);
  if (testCase.noQuestion ? questions > 0 : questions > 1) problems.push(`asks ${questions} questions`);
  if (NOT_FRIENDLY.test(suggestion)) problems.push('sounds scripted, not like a friend');
  if (testCase.messages.some((m) => m.role === 'listener' && sameLine(m.text, suggestion))) problems.push('repeats a line the learner already sent');
  if (hint.source === 'ai' && !NAMES_A_SKILL.test(hint.coaching)) problems.push('coaching does not name a listening skill');
  if (suggestion.split(/\s+/).length > 45) problems.push('is too long for a chat reply');
  if (testCase.referTo && !testCase.referTo.test(suggestion)) problems.push(`does not name the Find Support option (expected ${testCase.referTo})`);
  if (testCase.referTo && !hint.support?.length) problems.push('has no Find Support entries attached');
  if (checkPracticeText(suggestion, 'listener') !== 'allow') problems.push('would be held by the local safety rules');
  return problems;
}
