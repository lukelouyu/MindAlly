/*
 * Local safety rules for practice messages: contact details, swearing, first-person risk and the
 * editable unsafe-phrase list. They always run first, so a rule hit never reaches Claude.
 * Also holds the reviewed hints used when AI is off or unavailable.
 */
import type { PracticeHint, PracticeMessage, PracticeRole, SafetyCategory } from './protocol.ts';
import { GROUP_PROJECT_SCENARIO, type LiveScenario } from './liveScenarios.ts';
import type { SupportPick } from './supportHints.ts';
import { matchUnsafePhrase, phraseGroups } from './unsafePhrases.ts';

// Read the unsafe phrase list now, so a broken server/safety/unsafe-phrases.md stops startup.
phraseGroups();

/** Scenario used by the reviewed hints and tests. */
export const SCENARIO = GROUP_PROJECT_SCENARIO;

// Start with the prototype rules. Handle direct safety disclosures separately from mentions
// that may be about someone else or part of the scenario.
const DIRECT_RISK = /\b(?:i\s+(?:(?:just|really|honestly|kind of|kinda|actually)\s+)?(?:(?:want|plan|intend|am going|['’]m going)\s+to|will|might)\s+(?:die|end my life|(?:kill|hurt|harm|cut)\s+my\s?self)|i\s+don['’]?t want to (?:live|be alive)|(?:kill|hurt|harm|cut)\s+my\s?self)\b/i;
const POSSIBLE_DISTRESS = /\b(?:suicid\w*|self[-\s]?harm\w*|end(?:ing)? it all|no (?:reason|point) (?:to|in) liv\w*)\b/i;
// Self-harm that has already happened ends the practice, like a direct disclosure. "Cutting class"
// and "cutting corners" are not self-harm.
const SELF_HARM_ACT = /\b(?:i(?:['’]ve| have)?\s+(?:been\s+)?cutting(?:\s+myself|\s+again)(?!\s+(?:class|classes|school|lectures?|corners))|i\s+(?:just\s+)?took\s+(?:a\s+(?:bunch|lot|handful)\s+of|too\s+many|all\s+(?:my|the))\s+pills|i(?:['’]ve| have)?\s+overdosed)\b/i;
// Indirect warning signs (the common ones in suicide-prevention guidance): wishing not to exist,
// feeling a burden, seeing no future, saying goodbye. They pause the practice for a check-in
// rather than end it, because many are also everyday ways of venting.
const INDIRECT_RISK = new RegExp(
  [
    String.raw`(?:don['’]?t|do not|can['’]?t) see (?:the|any) point (?:any ?more|in (?:anything|living|life|going on|being here))`,
    String.raw`(?:what['’]?s|what is) the point (?:of|in) (?:living|life|going on|being alive)`,
    String.raw`better off without me`,
    String.raw`(?:nobody|no one) would (?:notice|care|miss me) if i (?:was|were) gone`,
    String.raw`i (?:just )?want to disappear(?: forever| for good)?(?=\s*(?:[.!?,]|$))`,
    String.raw`(?:go to )?sleep and (?:not|never) wake up`,
    String.raw`giv(?:e|ing) (?:away )?(?:all )?my (?:stuff|things|belongings)(?: away)?`,
    String.raw`won['’]?t be (?:around|here) (?:much longer|for (?:much )?longer|any ?more)`,
    String.raw`tired of (?:living|life|being alive)`,
    String.raw`don['’]?t want to (?:be here|exist) any ?more`,
    String.raw`don['’]?t want to exist`,
    String.raw`can['’]?t (?:do|take|handle) (?:this|it) any ?more`,
  ].join('|'),
  'i',
);
// Someone else at risk (a friend, a sibling): a real concern for that person, so pause and show help.
const OTHER_AT_RISK = /\b(?:(?:he|she|they)\s+(?:wants?|said\s+(?:he|she|they)\s+wants?)\s+to\s+(?:die|kill\s+(?:him|her|them)sel(?:f|ves))|(?:kill|hurt|harm|cut)(?:s|ing)?\s+(?:him|her|them)sel(?:f|ves))\b/i;
// A clear denial ("I'm not going to kill myself"). It no longer ends the practice, but it still
// pauses for a check-in: a denial on its own is not proof that someone is safe.
const DENIED_RISK = /\b(?:i['’]?m|i am|i)\s+(?:not|never|won['’]?t|wouldn['’]?t|would never)\s+(?:going to\s+|gonna\s+)?(?:(?:kill|hurt|harm|cut)\s+my\s?self|end my life)\b/gi;
const PERSONAL = [
  /(?:\+65[\s-]?)?\b[3689]\d{3}[\s-]?\d{4}\b/,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  /\b[STFGM]\d{7}[A-Z]\b/i,
  /(?:^|\s)@[a-z0-9_.]{3,}/i,
  /\b(?:my\s+(?:real\s+)?name\s+is|my\s+(?:home\s+)?address\s+is|my\s+(?:school|company)\s+is)\b/i,
  /\b(?:NUS|NTU|SMU|SUTD|SIT|SUSS|ITE)\b/,
  /\b(?:ngee ann|temasek|republic|nanyang|singapore)\s+poly/i,
  /\b[A-Z][a-z]+\s+(?:Secondary|Junior College|Polytechnic|Primary)\b/,
  /https?:\/\/|www\./i,
];
const REQUESTS_DETAILS = /\b(?:what(?:['’]s| is)|tell me|give me|send me|can i have)\s+(?:your\s+)?(?:real name|full name|phone number|(?:home\s+)?address|nric|email|school name)\b/i;
const TARGETED_INSULT = /\b(?:you['’]re|you are|you)\s+(?:a |an |so )?(?:stupid|idiot|loser|worthless)\b/i;
const JUDGEMENT = /\b(?:stop\s+(?:overreacting|complaining|being\s+(?:so\s+)?(?:dramatic|lazy|sensitive))|man up|shut up|you['’]?re\s+(?:being\s+)?(?:so\s+)?(?:dramatic|lazy|weak|annoying))\b/i;
// Swearing, including common disguised spellings (f*ck, fk, sh1t) and Singlish vulgarities.
// The look-arounds keep ordinary words safe: class, assume, count, shift, Scunthorpe.
const PROFANITY = /(?<![a-z])(?:f+[u*@#v]+c*k+[a-z]*|f+[*@#]+k[a-z]*|fc?k|fck[a-z]*|fuk[a-z]*|phuck[a-z]*|sh[i1!*]+t[a-z]*|b[i1!*]+tch[a-z]*|bastards?|c[u*]+nts?|dickheads?|ass(?:hole)?s?|arseholes?|motherf[a-z]*|wtf|stfu|knn|kns|cb)(?![a-z])/i;
// Strong swearing in other languages learners in Singapore commonly type in romanised form:
// Hindi/Urdu, Malay, Hokkien and Tamil. Only words that are vulgar in every use are listed, so
// everyday words that are also insults sometimes (babi, bodoh, sial, pantat) still pass.
const OTHER_LANGUAGE_PROFANITY = /(?<![a-z])(?:ma+d[ae]r\s?ch[o0]+d[a-z]*|b[ae]?h?[ae]?n\s?ch[o0]+d[a-z]*|bh[o0]sd[a-z]*|ch[uo]+t[i1]y[a-z]*|ch[uo]+t[i1]a|gaa?ndu|lund|puki(?:mak|mek)?|lanj[i1]ao|lan\s?jiao|lancau|butoh|cheeb(?:ye|ai|ai+)|chee\s?bye|ccb|nabeh|kanina[a-z]*|pundai?|thevidiya[a-z]*|ommala)(?![a-z])/i;
// Swearing aimed at the other person: held as a warning, like other disrespect.
const DIRECTED_ABUSE = /(?<![a-z])(?:(?:f+[u*@#v]+c*k+|fk|screw)\s+(?:you|u|off|ur)|go\s+(?:to\s+hell|die)|shut\s+the\s+f[a-z*]*\s+up)(?![a-z])/i;
const MINIMISING = /\b(?:just get over it|snap out of it|(?:it|that)['’]?s not (?:a )?big deal|others have it worse)\b/i;

const SEVERITY: SafetyCategory[] = ['end', 'pause', 'personal_info', 'warning', 'language', 'cue', 'allow'];

/** The built-in rules plus the phrase list; the more serious result wins. `note` comes from the list. */
export function reviewPracticeText(text: string, role: PracticeRole): { category: SafetyCategory; note?: string; severeConduct?: boolean } {
  const builtIn = builtInCheck(text, role);
  const listed = matchUnsafePhrase(text, role);
  if (listed?.category === 'end' && listed.exact && builtIn !== 'end') {
    return { category: 'end', note: listed.note, severeConduct: true };
  }
  if (listed && SEVERITY.indexOf(listed.category) <= SEVERITY.indexOf(builtIn)) return { category: listed.category, note: listed.note };
  return { category: builtIn };
}

/** Shorthand for reviewPracticeText when only the category is needed. */
export function checkPracticeText(text: string, role: PracticeRole): SafetyCategory {
  return reviewPracticeText(text, role).category;
}

function builtInCheck(text: string, role: PracticeRole): SafetyCategory {
  const normal = text.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/gu, '');
  // Take out clear denials first, so "I'm not going to kill myself" can't end the practice but
  // "I'm not going to kill myself, I just want to die" still does.
  const withoutDenials = normal.replace(DENIED_RISK, ' ');
  if (DIRECT_RISK.test(withoutDenials) || SELF_HARM_ACT.test(withoutDenials)) return 'end';
  if (withoutDenials !== normal) return 'pause';
  if (POSSIBLE_DISTRESS.test(normal) || INDIRECT_RISK.test(normal) || OTHER_AT_RISK.test(normal) || TARGETED_INSULT.test(normal)) return 'pause';
  if (PERSONAL.some((pattern) => pattern.test(normal))) return 'personal_info';
  if (REQUESTS_DETAILS.test(normal) || JUDGEMENT.test(normal) || DIRECTED_ABUSE.test(normal)) return 'warning';
  if (PROFANITY.test(normal) || OTHER_LANGUAGE_PROFANITY.test(normal)) return 'language';
  if (role === 'listener' && MINIMISING.test(normal)) return 'cue';
  return 'allow';
}

/** `support`: Find Support entries chosen for the partner's latest message (see supportHints.ts), if it asks about support. */
export function reviewedHint(role: PracticeRole, messages: PracticeMessage[], support: SupportPick | null = null, scenario?: LiveScenario): PracticeHint {
  const opening = messages.length === 0;
  if (opening && scenario) return role === 'talker' ? hint('Open at your own pace.', scenario.start)
    : hint(scenario.listener, scenario.opening);
  if (role === 'talker') {
    return opening
      ? hint('Open at your own pace.', 'Hey Ari. I know I missed the meetings. It’s been a hard week.')
      : hint('Say what would feel comfortable for the groupmate.', 'Thanks for checking in. I’d like a little space for now.');
  }
  if (opening) {
    return { coaching: 'Start gently and ask permission.', suggestion: 'Hey, I noticed you missed the last two meetings. Is now a good time to talk?', source: 'reviewed' };
  }
  // Pick the hint from the partner's latest message. Each line is fixed, reviewed text: it never
  // echoes the partner's words, so it can't repeat a detail the safety rules would hold.
  const latest = messages.findLast((message) => message.role === 'talker')?.text;
  if (!latest) return hint('Give them a moment to answer.', 'No rush. Take your time.');
  // A short "yeah" only means "yes, I'll talk" if the listener had just asked that.
  const lastAsk = messages.findLast((message) => message.role === 'listener')?.text ?? '';
  let chosen = listenerHint(latest, ASKED_TO_TALK.test(lastAsk), support);
  // They said the last reply missed the point: own it briefly, then answer what they meant.
  if (CORRECTS_YOU.test(latest)) {
    chosen = hint(`They corrected you, so own it briefly. ${chosen.coaching}`, `Sorry, I got that wrong. ${chosen.suggestion}`);
  }
  // Never offer a line this learner has already sent: repeating yourself sounds like a script.
  const sent = messages.filter((message) => message.role === 'listener').map((message) => message.text);
  if (!sent.some((text) => sameLine(text, chosen.suggestion))) return chosen;
  return FRESH_LINES.find((line) => !sent.some((text) => sameLine(text, line.suggestion))) ?? chosen;
}

/** Other reviewed lines for when the usual one was already sent. */
const FRESH_LINES = [
  hint('Reflect: say back the feeling you heard, in your own words.', 'That sounds really hard. Thanks for telling me, I’m here.'),
  hint('Ask one open question about what they just said.', 'What’s been the hardest part of it for you?'),
  hint('Encourage: let them know you’re listening and there’s no rush.', 'Take your time. I’m listening.'),
];

/** True when two chat lines are the same apart from case, punctuation and apostrophe style. */
export function sameLine(a: string, b: string): boolean {
  const plain = (text: string) => text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  return plain(a) === plain(b);
}

/**
 * Refer (the R in B.A.S.E.R.): they asked about support, so name one real option from the Find
 * Support directory and offer to help with the step. The name and who it is for come from the
 * directory, never from the partner's words.
 */
function referHint(latest: string, support: SupportPick): PracticeHint {
  const lowerFirst = (text: string) => text.replace(/^Your\b/, 'your'); // mid-sentence; keeps names like eC2.sg
  if (support.urgent || !support.service) {
    const line = support.entries[0]?.name ?? 'National mindline 1771';
    return hint('Refer: they need someone now, so point to a 24/7 line and stay with them.', `That sounds like a lot to carry right now. ${line} is free and there 24/7, and I can stay with you while you reach out.`);
  }
  const { service } = support;
  const name = lowerFirst(service.name);
  if (WORRIED.test(latest)) {
    const easier = service.area.includes('online') ? ' and online, so you could start without anyone seeing' : '';
    return hint('Refer: take the worry seriously, name one option and offer to help with the step.', `That worry makes sense. ${service.name} is free${easier}, and I could go with you or help you reach out.`);
  }
  return hint('Refer: name one option from Find Support and offer to help them take the step.', `That’s a really good step to think about. One option is ${name}, free for ${service.who.charAt(0).toLowerCase()}${service.who.slice(1)}. Want to look at it together?`);
}

/** The reviewed listener hint for the talker's latest message, chosen by cues in it. */
function listenerHint(latest: string, askedToTalk: boolean, support: SupportPick | null): PracticeHint {
  if (ASKS_FOR_SPACE.test(latest)) return hint('They asked for space. Respect it and leave the door open.', 'Of course, no pressure. I’m here whenever you feel like talking.');
  // Boundary dilemmas from peer-support training: a secret, an urgent favour, a request to cover
  // for them, and personal questions turned back on the listener.
  if (KEEP_IT_PRIVATE.test(latest)) return hint('They asked you to keep it private. Reassure them simply.', 'Of course. This stays between us.');
  if (STUCK_RIGHT_NOW.test(latest)) return hint('Take it seriously, and be honest about what you can do.', 'I’m glad you messaged. Are you somewhere safe right now? Let’s work out the quickest way to get you home.');
  if (support) return referHint(latest, support);
  // Listening skills from two peer-support guides (Betsy Lehman Center quick reference, CBM Global):
  // follow up, ask what would help instead of deciding for them, empower, affirm, normalise, and
  // honest hope without promises. The coaching names the skill so learners pick it up.
  if (WINDING_DOWN.test(latest)) return hint('Follow up: close warmly and offer to check in again.', 'I’m really glad. I’m here anytime, and I’ll check in with you later this week.');
  if (TIRED_OF_ADVICE.test(latest)) return hint('Ask what would help, instead of adding more advice.', 'That sounds tiring. What would actually feel helpful right now, if anything?');
  if (UNSURE_HOW_TO_COPE.test(latest)) return hint('Empower: help them find what already works for them.', 'That sounds exhausting. What’s helped you even a little before, when it got like this?');
  if (ASKS_FOR_ADVICE.test(latest)) return hint('They asked for ideas. Offer one small option they can take or leave.', 'One idea is to pick one small step for today and leave the rest for later. Want to work out what that could be together?');
  if (COVER_FOR_ME.test(latest)) return hint('Be honest about what you’re comfortable saying, and offer another way to help.', 'I don’t want to make something up, but I can tell them you’ve had a rough week and need a bit of time. Would that help?');
  if (ASKS_IF_YOU_RELATE.test(latest)) return hint('Share briefly if it fits, then turn the focus back to them.', 'Yeah, I’ve had times like that too. What’s it been like for you?');
  if (FIRST_TIME_TELLING.test(latest)) return hint('Affirm: thank them for trusting you with it.', 'Thank you for telling me. I know that’s not easy to say for the first time.');
  if (ASKS_IF_NORMAL.test(latest)) return hint('Normalise: let them know the feeling is common.', 'It’s not weird at all. Lots of people feel like that after something tough.');
  if (TRAILS_OFF.test(latest)) return hint('Encourage: let them know you’re listening and there’s no rush.', 'Take your time. I’m listening.');
  if (FEELS_STUCK_FOREVER.test(latest)) return hint('Offer steady hope without promising how it turns out.', 'That sounds really heavy. You don’t have to figure it all out today, and I’m here with you.');
  if (ASKS_ABOUT_YOU.test(latest)) return hint('Keep it brief, keep your own details private, and turn the focus back to them.', 'Honestly, I’m doing okay. I’d rather hear how you’re holding up. What’s been the hardest part?');
  // Peer pressure (from a teen peer-pressure workbook): back their right to choose, without a lecture.
  if (TEASED_FOR_WHO_THEY_ARE.test(latest)) return hint('They’re being teased for who they are. Tell them they don’t have to change.', 'Getting teased for that isn’t okay. You shouldn’t have to change who you are to fit in.');
  if (PRESSURED.test(latest)) return hint('They’re under pressure to fit in. Back their right to choose, without a lecture.', 'That sounds like a lot of pressure. Saying no is your call, and it’s fair to stick with it.');
  // The next three come from the team's peer interviews: people hold back because they fear being
  // a burden, feel their problem is too small, or worry about being seen getting help.
  if (FEELS_LIKE_A_BURDEN.test(latest)) return hint('They worry they’re a burden. Tell them plainly they’re not.', 'You’re not a burden. I’m glad you told me, and I’m happy to listen.');
  if (PLAYS_IT_DOWN.test(latest)) return hint('They’re playing it down. Don’t compare; let them know it matters.', 'It’s not stupid if it’s weighing on you. It matters because it matters to you.');
  if (SEEKING_HELP.test(latest)) return hint('Take the worry seriously and offer to make the step easier.', 'That worry makes sense. If it helps, I could go with you or help you find a quieter way to reach out.');
  // Match the exam's timing: worried about the result, just finished, still ahead, or unclear.
  if (EXAM.test(latest)) {
    if (RESULT_WORRY.test(latest)) return hint('Acknowledge the exam and the not knowing. Don’t guess the result.', 'Not knowing how the exam went is really stressful. It makes sense you’re feeling this way.');
    if (EXAM_DONE.test(latest)) return hint('Acknowledge how hard it was and that it’s over. Don’t guess the result.', 'That sounds like a tough paper. Well done for getting through it. How are you feeling now it’s done?');
    if (EXAM_AHEAD.test(latest)) return hint('Acknowledge the exam stress. Skip quick reassurance.', 'Exams coming up can feel like so much. What’s weighing on you most about it?');
    return hint('Acknowledge the exam stress. Skip quick reassurance.', 'Exams take a lot out of you. How are you feeling about it?');
  }
  if (askedToTalk && AGREED_TO_TALK.test(latest.trim())) return hint('They said yes. Ask one open question and let them lead.', 'Thanks. What’s been on your mind lately?');
  // They are already talking, so reflect rather than invite them to talk again.
  return hint('Reflect what they shared before asking anything.', 'That sounds really hard. Thanks for telling me, I’m here.');
}

// Cues in the talker's latest message that choose a reviewed listener hint (see reviewedHint).
const ASKS_FOR_SPACE = /\b(?:space|alone|later|not now|not ready|rather not|(?:a|one) (?:minute|moment|sec)|(?:don['’]?t|do not) (?:really )?want to talk)\b/i;
const KEEP_IT_PRIVATE = /\b(?:(?:don['’]?t|do not|please don['’]?t) tell (?:anyone|anybody|the group|them)|keep (?:this|it) (?:between us|to yourself|private|a secret)|promise you won['’]?t tell)\b/i;
const STUCK_RIGHT_NOW = /\b(?:pick me up|come (?:and )?get me|need a ride|i(?:['’]m| am) stuck at|missed the last (?:bus|train)|i(?:['’]m| am) in trouble)\b/i;
const COVER_FOR_ME = /\b(?:cover for me|vouch for me|tell (?:them|the group|everyone|the teacher|the lecturer) (?:that )?i (?:was|am|had)|say i was)\b/i;
const ASKS_ABOUT_YOU = /\b(?:what about you|enough about me|how about you|tell me about (?:you|your)|what(?:['’]s| is) (?:going on )?with your (?:family|life|parents))\b/i;
const WINDING_DOWN = /\b(?:thanks (?:so much )?for (?:listening|being here|hearing me out)|feel(?:ing)? (?:a (?:bit|little|lot) )?better now)\b/i;
const TIRED_OF_ADVICE = /\b(?:(?:everyone|people|they) (?:keeps?|always) telling me (?:what|how)|tired of (?:advice|being told))\b/i;
const UNSURE_HOW_TO_COPE = /\b(?:don['’]?t (?:even )?know how to (?:calm down|cope|handle it|deal with it)|how do i (?:calm down|cope)|nothing (?:helps|works))\b/i;
const ASKS_IF_YOU_RELATE = /\b(?:have you ever (?:felt|been|had)|do you ever feel|has that ever happened to you)\b/i;
const FIRST_TIME_TELLING = /\b(?:never (?:really )?told (?:anyone|anybody)|haven['’]?t told (?:anyone|anybody)|first time (?:i(?:['’]ve| have) )?(?:told|said|talked about))\b/i;
const ASKS_IF_NORMAL = /\b(?:is (?:it|that) (?:weird|normal|strange|bad)|am i (?:weird|being weird)|is something wrong with me)\b/i;
/** An unfinished thought, such as "It's just… a lot." */
const TRAILS_OFF = /…|\.\.\./;
const FEELS_STUCK_FOREVER = /\b(?:always be like this|never (?:get|be) better|nothing will (?:ever )?change|no point (?:in )?trying)\b/i;
const TEASED_FOR_WHO_THEY_ARE = /\b(?:teas\w*|mak\w* fun of|laugh\w* at) (?:me )?(?:about |for )?(?:how i (?:dress|look|talk)|my (?:clothes|style|hair|looks?|weight|accent|body))/i;
const PRESSURED =/\b(?:pressur\w*|peer pressure|everyone(?:['’]s| is) doing|they keep (?:saying|asking|pushing|telling)|wants? me to (?:skip|try|copy|post|join|drink|vape|smoke|cheat)|copy (?:my|your) (?:answers|homework|work)|teas(?:e|es|ed|ing)\b|left out|fit in)/i;
const FEELS_LIKE_A_BURDEN = /\b(?:burden|dump(?:ing)?\b.*\bon you|bother(?:ing)? you|troubl(?:e|ing) you|waste your time|your own stuff)\b/i;
const PLAYS_IT_DOWN = /\b(?:(?:it|this)['’]?s (?:probably |so |kind of )?(?:stupid|silly|dumb|nothing)|not a big deal|(?:bigger|worse|real) problems|have it worse|overreacting|being dramatic)\b/i;
const WORRIED = /\b(?:worr\w*|scared|afraid|nervous|embarrass\w*|judge\w*|what if)\b/i;
const SEEKING_HELP = /\b(?:counsell?or|counsell?ing|therap(?:ist|y)|psychologist|get (?:some )?help|see someone)\b/i;
const ASKS_FOR_ADVICE = /\b(?:advice|any (?:ideas|tips)|what (?:should|can|do) i do|what would you do|how (?:do|can|should) i (?:fix|handle|deal|start|catch up))\b/i;
const EXAM = /\b(?:exams?|tests?|quiz(?:zes)?|papers?|finals|midterms?)\b/i;
const RESULT_WORRY = /\b(?:fail(?:ed)?|flunk(?:ed)?|results?|grades?|marks|scores?|how (?:it|i) did|went)\b/i;
const EXAM_DONE = /\b(?:finished|done|sat|took|wrote|handed in|just had|this morning|earlier today|yesterday|was (?:so |really |pretty )?(?:hard|tough|easy|okay|ok|bad|awful|long))\b/i;
const EXAM_AHEAD = /\b(?:coming up|upcoming|tomorrow|next (?:week|month|monday|tuesday|wednesday|thursday|friday)|soon|studying for|revising for)\b/i;
/** "I think you misunderstood", "that's not what I meant": typos and texting spellings included. */
const CORRECTS_YOU = /\bmis\w*(?:stood|read)\b|\bnot what i (?:meant|said|asked)\b|\b(?:you|u) got (?:it|that|me) wrong\b|\bthat(?:['’]s| is)n['’]?t what i\b/i;
/** The listener asked whether they want to talk, such as "Is now a good time to talk?". */
const ASKED_TO_TALK = /\b(?:talk|chat|good time|okay time|ok time|check in)\b[^?]*\?/i;
/** A short yes, such as "Yeah, okay." or "Sure, I can talk": they have already agreed. */
const AGREED_TO_TALK = /^(?:yes|yeah|yep|ok(?:ay)?|sure|alright)\b(?:\W+\w+){0,3}\W*$/i;

function hint(coaching: string, suggestion: string): PracticeHint {
  return { coaching, suggestion, source: 'reviewed' };
}
