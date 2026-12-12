/*
 * Find Support in the AI Hint. When the partner asks about getting support (or worries about
 * it), the listener's hint can point to a real option, so learners practise referring a friend
 * (the "Refer" step of B.A.S.E.R. in the peer-support quick reference guide).
 *
 * Entries come only from the Find Support directory (server/seed/support.json, served from the
 * database), never from Claude: Claude may name one of them, but cannot invent a service, a
 * number or a link. University-only services are left out because the role-play is fictional
 * and has no real school.
 */
import type { CrisisLine, HintSupport, SupportDirectory, SupportService } from './protocol.ts';

/** The partner asks for support or someone to talk to, or is weighing whether to get help. */
const SUPPORT_TOPIC = new RegExp(
  [
    String.raw`\bcounsell?(?:or|ors|ing)\b`,
    String.raw`\btherap(?:ist|y)\b`,
    String.raw`\bpsychologist\b`,
    String.raw`\b(?:help|hot)line\b`,
    String.raw`\bprofessional help\b`,
    String.raw`\b(?:get|getting|find|finding|seek|seeking)\s+(?:some\s+|real\s+|proper\s+)?(?:help|support)\b`,
    String.raw`\bneed (?:some\s+|real\s+|proper\s+)?(?:help|support)\s*(?:[.!?,]|$)`,
    String.raw`\b(?:need|want) (?:someone|somebody) to talk to\b`,
    String.raw`\b(?:who|where) (?:can|could|should|do) i (?:talk to|go|turn to|get help|ask for help)\b`,
    String.raw`\bdon['’]?t know (?:who|where) to (?:talk to|go|turn|ask)\b`,
    String.raw`\b(?:who|where) (?:i|we) (?:can|could|should) (?:talk to|go|turn to)\b`,
    String.raw`\bis there (?:anyone|someone|somebody|anything|anywhere|a place)\b.*\b(?:talk|help|go)\b`,
    String.raw`\bsee someone\b`,
  ].join('|'),
  'i',
);
// Cues that choose which entries fit. All are about what the partner said, not who they are.
const URGENT = /\b(?:right now|tonight|can['’]?t (?:wait|cope|go on)|urgent|emergency|not safe|scared (?:for|of) (?:myself|my safety))\b/i;
const WORK = /\b(?:work|job|boss|office|colleagues?|shift)\b/i;
const PRIVATE = /\b(?:anonymous|online|text(?:ing)?|chat|what if (?:someone|people|anyone) (?:sees?|finds? out|knows?)|without (?:anyone|people) (?:knowing|seeing)|(?:don['’]?t want|scared|afraid|worried|nervous)\b.{0,30}\b(?:know|see|find out|think|judge))\b/i;
const PEER = /\b(?:someone my age|another student|other students|not (?:a |an )?(?:professional|adult|counsell?or)|peer)\b/i;
const SCHOOL = /\b(?:school|class|classes|teacher|exams?|lectures?|modules?|secondary|poly|jc|uni)\b/i;

/** True when the partner's message is about getting support, so the hint should include some. */
export function asksAboutSupport(text: string): boolean {
  return SUPPORT_TOPIC.test(text);
}

/** A service learners in a fictional role-play can be pointed to: free and not limited to one real university. */
function usable(service: SupportService): boolean {
  return service.cost === 'free' && service.type !== 'urgent' && (service.inst === null || service.inst === 'school');
}

/** The service that best fits what the partner said, or the first general free service. */
export function pickService(text: string, services: SupportService[]): SupportService | undefined {
  const options = services.filter(usable);
  const first = (test: (service: SupportService) => boolean) => options.find(test);
  // Prefer a service only for working adults, then any that includes them.
  if (WORK.test(text)) return first((s) => s.status.length === 1 && s.status[0] === 'work') ?? first((s) => s.status.includes('work')) ?? options[0];
  if (PRIVATE.test(text)) return first((s) => s.area.includes('online')) ?? options[0];
  if (PEER.test(text)) return first((s) => s.type === 'peer') ?? options[0];
  if (SCHOOL.test(text)) return first((s) => s.inst === 'school' && s.type === 'pro') ?? options[0];
  return first((s) => s.type === 'pro' && s.inst === null) ?? options[0];
}

function fromCrisis(line: CrisisLine): HintSupport {
  return { name: line.name, detail: line.detail };
}

function fromService(service: SupportService): HintSupport {
  return { name: service.name, detail: `${service.who}. Free. ${service.reach}` };
}

/** The Find Support entries a hint may mention, chosen from what the partner said. */
export interface SupportPick {
  urgent: boolean; // they sound like they need help now: lead with the 24/7 lines
  service?: SupportService; // the best-fitting service (absent when urgent)
  entries: HintSupport[]; // what the hint card shows, at most two
}

/**
 * The Find Support entries for a hint answering this message, or null when the message isn't
 * about support. Urgent wording gets the two 24/7 crisis lines; otherwise the best-fitting
 * service plus the first 24/7 line, so there is always a way to reach someone tonight.
 */
export function supportFor(text: string | undefined, directory: SupportDirectory): SupportPick | null {
  if (!text || !asksAboutSupport(text)) return null;
  if (URGENT.test(text)) return { urgent: true, entries: directory.crisis.slice(0, 2).map(fromCrisis) };
  const service = pickService(text, directory.services);
  const entries = [...(service ? [fromService(service)] : []), ...directory.crisis.slice(0, 1).map(fromCrisis)];
  return { urgent: false, service, entries };
}
