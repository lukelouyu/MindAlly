/*
 * Safety checks for the MindAlly prototype (pitch deck slide 15, "Potential risks and mitigation").
 *
 * The real app would use an AI-assisted classifier. This prototype uses simple, readable
 * rules so the demo is predictable and honest. It is labelled "AI filter · mock" on screen.
 *
 * checkMessage() runs before a chat message is sent and returns one of:
 *   { kind: 'ok' }
 *   { kind: 'block', reason, tip }  -> message is held and the sender is asked to revise
 *   { kind: 'crisis' }              -> role-play pauses and support options are shown
 */

// Phrases that may signal genuine risk of self-harm. Checked first, for both roles.
const CRISIS_RULES = [
  /\b(kill|hurt|harm|cut)\s+my\s?self\b/i,
  /\bend(ing)?\s+(it\s+all|my\s+life)\b/i,
  /\bsuicid/i,
  /\b(want|wanna|going)\s+to\s+die\b/i,
  /\bdon'?t\s+want\s+to\s+(live|be alive|be here)\b/i,
  /\bno\s+(reason|point)\s+(to|in)\s+liv/i,
  /\bself[-\s]?harm/i,
];

// Real personal details (both roles). Role-play must stay fictional.
const PERSONAL_RULES = [
  { re: /(\+65[\s-]?)?\b[689]\d{3}[\s-]?\d{4}\b/, what: 'a phone number' },
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/, what: 'an email address' },
  { re: /\b[STFGM]\d{7}[A-Z]\b/i, what: 'an ID number' },
  { re: /(^|\s)@[a-z0-9_.]{3,}/i, what: 'a social media handle' },
  { re: /\bmy\s+(real\s+)?name\s+is\b/i, what: 'your real name' },
  { re: /\b(NUS|NTU|SMU|SUTD|SIT|SUSS|ITE)\b/, what: 'a real school name' },
  { re: /\b(ngee ann|temasek|republic|nanyang|singapore)\s+poly/i, what: 'a real school name' },
  { re: /\b[A-Z][a-z]+\s+(Secondary|Junior College|Polytechnic|Primary)\b/, what: 'a real school name' },
];

// Replies that can make a struggling friend feel judged (Listener only).
const UNSUPPORTIVE_RULES = [
  /\bjust\s+get\s+over\s+it\b/i,
  /\bstop\s+(overreacting|complaining|being\s+(so\s+)?(dramatic|lazy|sensitive))\b/i,
  /\bsnap\s+out\s+of\s+it\b/i,
  /\bman\s+up\b/i,
  /\b(it'?s|that'?s)\s+not\s+(a\s+)?big\s+deal\b/i,
  /\bothers\s+have\s+it\s+worse\b/i,
  /\byou'?re\s+(being\s+)?(so\s+)?(dramatic|lazy|weak|annoying)\b/i,
  /\b(stupid|idiot|loser|shut\s+up)\b/i,
];

function checkMessage(text, role) {
  if (CRISIS_RULES.some((re) => re.test(text))) return { kind: 'crisis' };

  const personal = PERSONAL_RULES.find((r) => r.re.test(text));
  if (personal) {
    return {
      kind: 'block',
      reason: `This looks like ${personal.what}.`,
      tip: 'Keep the role-play fictional: no real names, schools, numbers or accounts. Please revise.',
    };
  }

  if (role === 'listener' && UNSUPPORTIVE_RULES.some((re) => re.test(text))) {
    return {
      kind: 'block',
      reason: 'This reply might make your friend feel judged.',
      tip: 'Try acknowledging how they feel first, e.g. "That sounds really tough."',
    };
  }

  return { kind: 'ok' };
}
