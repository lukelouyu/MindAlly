/*
 * Find Support directory data for the MindAlly prototype.
 *
 * Every entry was checked against the source page named in `src` on the date in CHECKED.
 * Before a real launch, re-check each entry with the provider: hours, eligibility and
 * phone numbers change. Anything we could not confirm is described cautiously
 * (for example "check with NTU" for cost) rather than guessed.
 *
 * type:   urgent | pro (healthcare professional) | peer (student supporters)
 *         | circle (support circle) | self (online self-help)
 * status: sec (secondary) | jc (JC / MI) | poly (poly / ITE) | uni (university) | work (working adult)
 * area:   central | west | island (islandwide / many locations) | online (online or phone)
 * cost:   free | paid (paid or subsidised) | ask (not published, check with provider)
 * inst:   null (open to all who fit) | 'NUS' | 'NTU' | 'school' (your own school)
 */
const CHECKED = '10 Dec 2026';

// Always shown at the top of Find Support, whatever the filters.
const CRISIS = [
  {
    name: 'National mindline 1771',
    detail: '24/7 · call, WhatsApp or webchat · trained counsellors',
    actions: [['Call 1771', 'tel:1771'], ['WhatsApp 6669 1771', 'https://wa.me/6566691771'], ['Webchat', 'https://www.mindline.sg/']],
    src: 'https://www.moh.gov.sg/newsroom/national-mindline-1771-to-provide--round-the-clock-support-for-mental-health/',
  },
  {
    name: 'Samaritans of Singapore (SOS)',
    detail: '24-hour hotline · CareText on WhatsApp',
    actions: [['Call 1767', 'tel:1767'], ['WhatsApp 9151 1767', 'https://wa.me/6591511767']],
    src: 'https://www.sos.org.sg/contact-us/',
  },
];

const SUPPORT = [
  {
    name: 'CHAT (IMH)',
    type: 'pro',
    who: 'Ages 16–30 living in Singapore',
    cost: 'free',
    status: ['jc', 'poly', 'uni', 'work'],
    area: ['central'],
    inst: null,
    reach: 'Confidential mental health check at *SCAPE, Orchard. Book on the CHAT site.',
    url: 'https://www.nhghealth.com.sg/imh/chat',
    src: 'https://www.nhghealth.com.sg/imh/chat/about-chat',
  },
  {
    name: 'eC2.sg (Fei Yue)',
    type: 'pro',
    who: 'Ages 12–25',
    cost: 'free',
    status: ['sec', 'jc', 'poly', 'uni', 'work'],
    area: ['online'],
    inst: null,
    reach: 'Quick Chat: a free one-to-one online screening chat. Check the site for hours.',
    url: 'https://fycs.org/ec2-sg/',
    src: 'https://fycs.org/ec2-sg/',
  },
  {
    name: 'CREST-Youth & ReConnect (Fei Yue)',
    type: 'pro',
    who: 'Ages 12–25',
    cost: 'free',
    status: ['sec', 'jc', 'poly', 'uni', 'work'],
    area: ['island'],
    inst: null,
    reach: 'Free individual counselling and group activities in the community.',
    url: 'https://fycs.org/crest-youth-reconnect/',
    src: 'https://fycs.org/crest-youth-reconnect/',
  },
  {
    name: 'Polyclinic doctor',
    type: 'pro',
    who: 'Anyone · first stop for subsidised care',
    cost: 'paid',
    status: ['sec', 'jc', 'poly', 'uni', 'work'],
    area: ['island'],
    inst: null,
    reach: 'Walk in. The doctor assesses and refers you on. Subsidies apply for eligible residents.',
    url: 'https://www.aic.sg/care-services/mental-health-general-practitioner-partnership-polyclinic',
    src: 'https://www.moh.gov.sg/seeking-healthcare/find-a-medical-facility/mental-health-services/primary-mental-healthcare-services',
  },
  {
    name: 'Your school counsellor',
    type: 'pro',
    who: 'Students at your school',
    cost: 'free',
    status: ['sec', 'jc', 'poly'],
    area: ['island'],
    inst: 'school',
    reach: 'Ask your form teacher or student services office to arrange a session.',
    url: 'https://www.moh.gov.sg/newsroom/whole-of-society-efforts-to-support-mental-health-and-well-being-of-youths-in-singapore/',
    src: 'https://www.moh.gov.sg/newsroom/whole-of-society-efforts-to-support-mental-health-and-well-being-of-youths-in-singapore/',
  },
  {
    name: 'Your school’s peer supporters',
    type: 'peer',
    who: 'Students at your school or IHL',
    cost: 'free',
    status: ['sec', 'jc', 'poly', 'uni'],
    area: ['island'],
    inst: 'school',
    reach: 'Trained student peer supporters. Ask your student services office how to reach them.',
    url: 'https://www.moh.gov.sg/newsroom/whole-of-society-efforts-to-support-mental-health-and-well-being-of-youths-in-singapore/',
    src: 'https://www.moh.gov.sg/newsroom/whole-of-society-efforts-to-support-mental-health-and-well-being-of-youths-in-singapore/',
  },
  {
    name: 'NUS University Counselling Services',
    type: 'pro',
    who: 'Full-time NUS students',
    cost: 'free',
    status: ['uni'],
    area: ['west'],
    inst: 'NUS',
    reach: 'By appointment. Request one online on the UCS page.',
    url: 'https://nus.edu.sg/hwb/ucs',
    src: 'https://nus.edu.sg/hwb/ucs',
  },
  {
    name: 'NUS Peer Student Supporters',
    type: 'peer',
    who: 'NUS students',
    cost: 'free',
    status: ['uni'],
    area: ['west', 'online'],
    inst: 'NUS',
    reach: 'Talk to a trained student peer. Open “Peer Student Support” in the uNivUS app.',
    url: 'https://nus.edu.sg/hwb/students/',
    src: 'https://nus.edu.sg/hwb/students/',
  },
  {
    name: 'NUS Lifeline',
    type: 'urgent',
    who: 'NUS · 24-hour psychological emergencies',
    cost: 'free',
    status: ['uni'],
    area: ['online'],
    inst: 'NUS',
    reach: 'Call 6516 7777 any time in a psychological emergency.',
    url: 'https://nus.edu.sg/hwb/ucs',
    src: 'https://nus.edu.sg/hwb/ucs',
  },
  {
    name: 'NTU University Counselling Centre',
    type: 'pro',
    who: 'NTU students',
    cost: 'ask',
    status: ['uni'],
    area: ['west'],
    inst: 'NTU',
    reach: 'Book with a mental health practitioner using the online form.',
    url: 'https://www.ntu.edu.sg/life-at-ntu/student-life/student-well-being',
    src: 'https://ntu.edu.sg/life-at-ntu/student-life/ntu-wellbeing/student-well-being/student-counselling',
  },
  {
    name: 'Well-Being Circles',
    type: 'circle',
    who: 'Young adults and community members',
    cost: 'free',
    status: ['jc', 'poly', 'uni', 'work'],
    area: ['island'],
    inst: null,
    reach: 'Community peer-support circles that build well-being skills together.',
    url: 'https://www.nyc.gov.sg/newsroom/looping-through-mental-challenges-with-well-being-circles-programme/',
    src: 'https://www.moh.gov.sg/newsroom/whole-of-society-efforts-to-support-mental-health-and-well-being-of-youths-in-singapore/',
  },
  {
    name: 'mindline at work',
    type: 'self',
    who: 'Working adults',
    cost: 'free',
    status: ['work'],
    area: ['online'],
    inst: null,
    reach: 'Free self-guided tools and local support resources for stress at work.',
    url: 'https://mindline.sg/workspace',
    src: 'https://www.hpb.gov.sg/workplace/workplace-outreach-wellness-programme/mindline-at-work',
  },
];

// Colour coding for support types (the deck noted mindline.sg lacks colour coding).
const TYPES = {
  urgent: { label: 'Urgent help', cls: 't-urgent' },
  pro: { label: 'Healthcare professional', cls: 't-pro' },
  peer: { label: 'Student supporters', cls: 't-peer' },
  circle: { label: 'Support circle', cls: 't-circle' },
  self: { label: 'Online self-help', cls: 't-self' },
};

const COST_TEXT = { free: 'Free', paid: 'Paid · subsidies available', ask: 'Cost: check with provider' };

const FILTERS = [
  { k: 'status', label: 'I am a', opts: [['any', 'Anyone'], ['sec', 'Secondary'], ['jc', 'JC / MI'], ['poly', 'Poly / ITE'], ['uni', 'University'], ['work', 'Working adult']] },
  { k: 'area', label: 'Where', opts: [['any', 'Anywhere'], ['central', 'Central'], ['west', 'West'], ['island', 'Islandwide'], ['online', 'Online / phone']] },
  { k: 'cost', label: 'Cost', opts: [['any', 'Any'], ['free', 'Free'], ['paid', 'Paid / subsidised']] },
  { k: 'inst', label: 'My school', opts: [['any', 'Any'], ['NUS', 'NUS'], ['NTU', 'NTU'], ['school', 'Other school']] },
];

// True when a service fits every chosen filter ("any" matches everything).
function fitsFilters(s, f) {
  return (f.status === 'any' || s.status.includes(f.status))
    && (f.area === 'any' || s.area.includes(f.area))
    && (f.cost === 'any' || s.cost === f.cost)
    && (f.inst === 'any' || s.inst === null || s.inst === f.inst);
}
