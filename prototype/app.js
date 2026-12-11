/*
 * MindAlly prototype simulator.
 *
 * Two phones share one mock "session" object, so tapping through either phone moves both,
 * like two learners paired in Random or Friend Mode. Everything is local and fictional:
 * no network, no real chat, the AI hint is pre-written and the AI filter is rule-based
 * (see safety.js). Find Support lists real services (see support-data.js).
 *
 *   index.html               -> clickable prototype (press T to fast-forward a round timer)
 *   index.html?demo=1        -> scripted walkthrough of the whole app (about 78 s)
 *   index.html?demo=1&from=3 -> start the walkthrough at part 3 (parts 1–5)
 *   index.html?demo=1&rec=1  -> same, but waits for window.startDemo() (used by tools/record.mjs)
 *   index.html?reset=1       -> clear the saved real-world step and check-in on this browser
 *
 * Load order (index.html): support-data.js, safety.js, then this file.
 */

// ---------------------------------------------------------------- icons
const I = {
  heart: '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M8.6 11.4l2.1 2 4.7-4.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#12382c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lock: '<svg width="20" height="20" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  users: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17 14.6c1.8.6 3 2.1 3.5 4.4"/></svg>',
  hash: '<b style="font-size:19px">#</b>',
  flag: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
  buoy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M6 6l3.5 3.5M14.5 14.5L18 18M18 6l-3.5 3.5M9.5 14.5L6 18"/></svg>',
  clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2" stroke-linecap="round"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
  spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8z"/><path d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"/></svg>',
  shield: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z"/><path d="M9 12l2 2 4-4" stroke-linecap="round"/></svg>',
  chat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="#12382c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  swap: '<svg class="arrows" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#134a3a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg>',
  status: '<span><svg width="17" height="11" viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor"/><rect x="4.5" y="5" width="3" height="6" rx="1" fill="currentColor"/><rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="currentColor"/><rect x="13.5" y="0" width="3" height="11" rx="1" fill="currentColor"/></svg><svg width="16" height="11" viewBox="0 0 16 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M1 3.8a10 10 0 0 1 14 0M3.5 6.4a6.4 6.4 0 0 1 9 0M6 9a2.8 2.8 0 0 1 4 0"/></svg><svg width="24" height="12" viewBox="0 0 24 12"><rect x=".8" y=".8" width="20" height="10.4" rx="3" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="2.8" y="2.8" width="16" height="6.4" rx="1.5" fill="currentColor"/><rect x="22" y="4" width="1.6" height="4" rx=".8" fill="currentColor"/></svg></span>',
};

const AVATAR = { listener: 'assets/avatar-listener.png', talker: 'assets/avatar-talker.png' };

// ---------------------------------------------------------------- content
// Ari's scenario from the proposal and deck slide 8.
const SCENARIO = {
  title: 'A usually upbeat groupmate has missed two project meetings.',
  body: 'The Listener plays Ari, who wants to check in privately. The Talker plays the groupmate, who can choose to talk or ask for space.',
};
const ROLE_TEXT = {
  listener: 'Check in privately. Ask if now is a good time, listen first, and respect it if they want space.',
  talker: 'Play the groupmate. Share at your own pace, or ask for space. Keep it fictional.',
};
// AI Hint · mock: an opening line before anyone speaks, then "reflect before you suggest" (slide 8).
const HINTS = {
  open: { tip: 'Start gently and ask permission.', text: 'Hey, I noticed you missed the last two meetings. Is now a good time to talk?' },
  reflect: { tip: 'Reflect before you suggest.', text: 'It sounds like keeping up has been hard.' },
};
// Observable skills rated privately in the debrief (0–2 each, the proposal's 0–6 rubric).
const SKILLS = [
  ['listen', 'Listened before giving advice'],
  ['respect', 'Respected their pace and choices'],
  ['next', 'Suggested a fitting next step'],
];
const SCALE = ['Not yet', 'Partly', 'Yes'];
// Voluntary real-world steps offered after each session.
const ACTIONS = [
  'Check in privately with someone who seems off, if the moment feels right',
  'Invite a quieter friend to the next meal or meeting, and let them say no',
  'Share a Find Support option with someone who asks for it',
];
const DID = ['Checked in privately', 'Invited someone along', 'Shared a support option', 'Something else'];
const LIMIT = { sessions: 5, friend: 2 }; // per five-hour window (slide 15)
const BASE_POINTS = 60;

// ---------------------------------------------------------------- state
// One object per phone. "a" is C1 (Ari), "b" is C2 (the partner).
const freshFilters = () => ({ status: 'any', area: 'any', cost: 'any', inst: 'any' });
const P = {
  a: { side: 'a', name: 'Ari', partnerName: 'Amazing Cat', mode: 'random', role: 'listener', dur: 5, screen: 'home',
       sessions: { used: 2, friend: 1 }, points: { base: 240, bonus: 40, rounds: 6 },
       agreed: {}, rate: {}, tip: '', saved: false, pick: null, bonusIn: 0,
       action: null, follow: null, f: freshFilters() },
  b: { side: 'b', name: 'there', partnerName: 'Ari', mode: 'random', role: 'listener', dur: 5, screen: 'home',
       sessions: { used: 0, friend: 0 }, points: { base: 120, bonus: 20, rounds: 4 },
       agreed: {}, rate: {}, tip: '', saved: false, pick: null, bonusIn: 0,
       action: null, follow: null, f: freshFilters() },
};
// The shared mock session that both phones read from.
// How long "Partner found!" stays before the safety check opens.
let MATCH_HOLD = 2400;
const S = { waiting: new Set(), briefed: new Set(), ready: new Set(), round: 1, total: 300, timer: 300,
            tick: null, paused: false, msgs: [], room: null, matching: false };

const other = (side) => (side === 'a' ? 'b' : 'a');
const screenEl = (side) => document.querySelector(`#phone-${side} .screen`);
const q = (side, sel) => screenEl(side).querySelector(sel);
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Save the real-world step and check-in on this browser only (no network, no names).
const STORE = (side) => `mindally.${side}`;
function persist(side) {
  if (DEMO) return;
  const { action, follow } = P[side];
  try { localStorage.setItem(STORE(side), JSON.stringify({ action, follow })); } catch { /* private mode */ }
}
function restore(side) {
  try { Object.assign(P[side], JSON.parse(localStorage.getItem(STORE(side)) || '{}')); } catch { /* ignore */ }
}

// ---------------------------------------------------------------- shared fragments
const status = (dark) => `<div class="status ${dark ? 'dark' : ''}"><span>9:41</span>${I.status}</div>`;
const topbar = (title, right = '') =>
  `<div class="topbar"><button class="icon-btn" data-act="back" aria-label="Back">${I.back}</button><h2>${title}</h2>${right}</div>`;
const note = (text) => `<div class="note">${I.lock}<span>${text}</span></div>`;
const links = (withDecline) => `<div class="links">
  ${withDecline ? `<button class="decline" data-act="decline">${I.x} Decline</button>` : ''}
  <button data-act="report">${I.flag} Report</button>
  <button data-act="support">${I.buoy} Find Support</button></div>`;
const timerChip = (on) => `<span class="chip timer ${on ? '' : 'off'}">${I.clock}<span class="t">${mmss(S.timer)}</span></span>`;
// Session progress tracker shown on every practice screen: where the pair is in the session.
const STAGES = ['Scenario', 'Round 1', 'Swap', 'Round 2', 'Debrief'];
const progress = (now) => `<div class="prog" aria-label="Session progress">${STAGES.map((st, i) =>
  `<div class="st ${i < now ? 'done' : i === now ? 'now' : ''}"><i></i><span>${i < now ? '✓ ' : ''}${st}</span></div>`).join('')}</div>`;
// Thin bar under the chat title that fills as the round timer runs.
const timeBar = () => `<div class="tbar"><i style="width:${((S.total - S.timer) / S.total) * 100}%"></i></div>`;
const roleName = (r) => (r === 'listener' ? 'Listener' : 'Talker');

// Home card for the one-week check-in on the step chosen after practice.
function followCard(p) {
  if (!p.action || p.follow?.hidden) return '';
  const f = p.follow || {};
  let inner;
  if (!f.stage) {
    inner = `<b>Did a suitable opportunity arise?</b>
      <small>Your step: “${esc(p.action)}”</small>
      <div class="fbtns"><button data-act="fu" data-v="yes">Yes</button><button data-act="fu" data-v="notyet">Not yet</button><button data-act="fu" data-v="skip">Skip</button></div>`;
  } else if (f.stage === 'what') {
    inner = `<b>If it did, what did you do?</b>
      <div class="fbtns wrap">${DID.map((d, i) => `<button data-act="fu2" data-v="${i}">${d}</button>`).join('')}<button data-act="fu" data-v="skip">Skip</button></div>`;
  } else {
    const msg = f.answer === 'notyet'
      ? 'That’s okay. Opportunities come when they come. Practise again any time.'
      : f.answer === 'skip' ? 'Skipped. Nothing was saved.' : 'Thanks for trying it. Small steps like this are how support starts.';
    inner = `<b>${msg}</b><div class="fbtns"><button data-act="fuclose">Close</button></div>`;
  }
  return `<div class="follow"><div class="ftag">1-week check-in · optional</div>${inner}
    <div class="fine">Demo shows it now. The app asks 7 days later, and stores no names or details.</div></div>`;
}

// Find Support: crisis lines first, then simple filters and colour-coded results (slides 10–11).
function guideInner(p) {
  const list = SUPPORT.filter((s) => fitsFilters(s, p.f));
  const crisis = CRISIS.map((c) => `<div class="crow"><div><b>${c.name}</b><small>${c.detail}</small></div>
      <div class="cbtns">${c.actions.map(([t, href]) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`).join('')}</div></div>`).join('');
  const chips = FILTERS.map((fl) => `<div class="frow"><span class="flabel">${fl.label}</span><div class="chips">${fl.opts.map(([v, t]) =>
      `<button class="chip-btn ${p.f[fl.k] === v ? 'on' : ''}" data-act="filt" data-k="${fl.k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
  const cards = list.map((s, i) => `<div class="svc-card ${TYPES[s.type].cls}">
      <div class="svc-top"><span class="ttag">${TYPES[s.type].label}</span><span class="cost">${COST_TEXT[s.cost]}</span></div>
      <b>${s.name}</b><small>${s.who}</small><p>${s.reach}</p>
      <div class="svc-btns"><a href="${s.url}" target="_blank" rel="noopener">Official page ↗</a>
        <button data-act="share" data-i="${SUPPORT.indexOf(s)}">Share with a friend</button></div></div>`).join('');
  return `<div class="crisis-strip"><div class="ctitle">Need help now? Free and 24/7</div>${crisis}</div>
    ${chips}
    <div class="count">${list.length} option${list.length === 1 ? '' : 's'} for you</div>
    ${cards || '<div class="empty">No exact match. Try “Anywhere” or “Any”, or use the 24/7 lines above.</div>'}
    <div class="srcnote">Listings checked on ${CHECKED} against each provider’s official page. In an emergency, call 995.</div>`;
}

// ---------------------------------------------------------------- screens
const VIEWS = {
  home: (p) => {
    const card = followCard(p);
    return `<div class="home-head">${status(true)}
      <div class="home-brand"><span>${I.heart} MindAlly</span><em>Mock practice</em></div>
      <div class="home-hello">Hello, ${p.name}.</div><div class="home-sub">Practise a hard conversation.</div></div>
    <div class="body">
      <div class="home-pts ${card ? 'tight' : ''}"><div><div class="label" style="margin:0">Your points</div><div class="home-big">${p.points.base}</div><small>Base points</small></div>
        <div class="home-side"><b>+${p.points.bonus}</b><small>Rating bonus</small><b style="font-size:16px;margin-top:10px">${p.points.rounds} rounds done</b></div></div>
      <button class="btn primary" data-act="practise" style="margin-top:${card ? 12 : 18}px">${I.heart} Let's practise</button>
      ${card}
      <button class="navrow" data-act="guide"><span class="ic">${I.buoy}</span>Find Support<span class="chev">›</span></button>
      <button class="navrow" data-act="rewards"><span class="ic">${I.flag}</span>Points &amp; Rewards<span class="chev">›</span></button>
      <button class="navrow" data-act="forum" style="border:0"><span class="ic">${I.chat}</span>Community forum<span class="later">Later</span><span class="chev">›</span></button>
      ${card ? '' : '<img class="home-art" src="assets/illustration.png" alt="">'}
    </div>`;
  },

  pairing: (p) => {
    const x = p.dur === 5 ? 34 : 246;
    return `${topbar('Pairing')}
    <div class="body">
      <div class="h1">Choose how to pair</div>
      <div class="seg">
        <button class="${p.mode === 'random' ? 'on' : ''}" data-act="mode" data-val="random">Random Mode</button>
        <button class="${p.mode === 'friend' ? 'on' : ''}" data-act="mode" data-val="friend">Friend Mode</button>
      </div>
      <div class="label">Choose your role</div>
      <div class="roles">
        ${['listener', 'talker'].map((r) => `<button class="role ${p.role === r ? 'on' : ''}" data-act="role" data-val="${r}">
            <span class="radio"></span><b>${roleName(r)}</b><img src="${AVATAR[r]}" alt=""></button>`).join('')}
      </div>
      <hr>
      <div class="label" style="margin-top:0">Duration per round</div>
      <div class="gauge">
        <svg width="280" height="150" viewBox="0 0 280 150"><path d="M 24 140 A 116 116 0 0 1 256 140" fill="none" stroke="#d6e2d8" stroke-width="8" stroke-linecap="round"/><circle cx="${x}" cy="96" r="7" fill="#134a3a"/></svg>
        <div class="val"><b>${p.dur}</b><span>Minutes</span></div>
        <button class="min ${p.dur === 5 ? 'on' : ''}" data-act="dur" data-v="5">5 min</button>
        <button class="max ${p.dur === 10 ? 'on' : ''}" data-act="dur" data-v="10">10 min</button>
      </div>
      <div class="limits">${I.clock} This 5-hour window: <b>${p.sessions.used} / ${LIMIT.sessions}</b> sessions · Friend Mode <b>${p.sessions.friend} / ${LIMIT.friend}</b></div>
      <div style="height:10px"></div>
      ${p.mode === 'random'
        ? `<button class="btn primary" data-act="find">${I.users} Find a partner</button>`
        : `<button class="btn primary" data-act="room">${I.users} Create a room for a friend</button>`}
      <div style="height:10px"></div>
      <button class="btn" data-act="code">${I.hash} Enter a room code</button>
    </div>${links(false)}`;
  },

  waiting: (p) => `${topbar('Pairing')}
    <div class="body">
      <div class="wait">
        ${p.matched
          ? `<div class="pair"><img src="${AVATAR[p.role]}" alt=""><span class="link"></span><img src="${AVATAR[p.role === 'listener' ? 'talker' : 'listener']}" alt=""></div>
             <h3>Partner found!</h3><p>You're paired with <b>${p.partnerName}</b>.<br>Next: a quick safety check.</p>`
          : p.hosting
            ? `<div class="roomcode">${S.room?.code}</div><h3>Share this room code</h3>
               <p>Tell your friend in person or by message.<br>Waiting for them to join…</p>`
            : `<div class="spinner"></div><h3>Finding a partner…</h3>
               <p>Random Mode · ${p.dur} min · You'll be the ${roleName(p.role)}</p>`}
      </div>
      <button class="btn" data-act="cancel" style="margin-bottom:6px">Cancel</button>
    </div>${links(false)}`,

  // Short safety briefing and boundaries check before every role-play (proposal step 1).
  brief: (p) => {
    const both = p.agreed.fictional && p.agreed.tools;
    const done = S.briefed.has(p.side);
    return `${topbar('Before you start')}
    <div class="body">
      <div class="h1">Quick safety check</div>
      <div class="rule"><b>Keep it fictional</b><span>Play the scenario. Don't share real names, schools, numbers or events.</span></div>
      <div class="rule"><b>Stop any time</b><span>Decline ends the session at once. No reason needed, and you keep your base points.</span></div>
      <div class="rule"><b>Help is one tap away</b><span>Report and Find Support stay on every screen. If something real comes up, national mindline 1771 is there 24/7.</span></div>
      <div style="height:6px"></div>
      <button class="tick ${p.agreed.fictional ? 'on' : ''}" data-act="agree" data-k="fictional"><i>${I.check}</i>I'll keep this role-play fictional</button>
      <button class="tick ${p.agreed.tools ? 'on' : ''}" data-act="agree" data-k="tools"><i>${I.check}</i>I know where Decline, Report and Find Support are</button>
      <div style="flex:1"></div>
      <button class="btn primary ${done ? 'waiting' : ''}" data-act="brief" ${both || done ? '' : 'disabled'}>${done ? 'Agreed ✓' : 'I agree'}</button>
      <div class="ready-state">${done ? `Waiting for ${p.partnerName}…` : ''}</div>
    </div>${links(true)}`;
  },

  scenario: (p) => `${topbar('Practice', timerChip(false))}
    <div class="body">
      ${progress(0)}
      <div class="h1">Before you start</div>
      <div class="card"><div class="tag">Fictional scenario</div><h3>${SCENARIO.title}</h3><p>${SCENARIO.body}</p></div>
      <div class="label">Your role · Round 1 of 2</div>
      <div class="myrole"><img src="${AVATAR[p.role]}" alt=""><div><small>YOU ARE THE</small>
        <b>${roleName(p.role)}</b><p>${ROLE_TEXT[p.role]}</p></div></div>
      <div style="height:12px"></div>
      ${note('Chat and timer unlock after both learners tap Ready.')}
      <div style="flex:1"></div>
      <button class="btn primary ${S.ready.has(p.side) ? 'waiting' : ''}" data-act="ready">${S.ready.has(p.side) ? 'Ready ✓' : 'Ready'}</button>
      <div class="ready-state">${S.ready.has(p.side) ? `Waiting for ${p.partnerName} to tap Ready…` : ''}</div>
    </div>${links(true)}`,

  chat: (p) => `${topbar(`Round ${S.round} of 2`, timerChip(true))}
    <div class="body">
      ${progress(S.round === 1 ? 1 : 3)}
      <div class="h1" style="margin:10px 0 6px">Your conversation <span class="rolepill">You: ${roleName(p.role)}</span></div>
      ${timeBar()}
      <div class="msgs"></div>
      <div class="typing">··· ${p.partnerName} is typing…</div>
      <div class="filter-slot"></div>
      <div class="hint-slot"></div>
      <div class="composer">
        <textarea placeholder="${p.role === 'listener' ? 'Write a supportive reply…' : 'Share how your character feels…'}"></textarea>
        <button class="send" data-act="send" aria-label="Send">${I.up}</button>
      </div>
    </div>${links(true)}`,

  swap: (p) => `${topbar('Round 2 of 2', timerChip(false))}
    <div class="body">
      ${progress(2)}
      <div class="swap">
        <div class="swapvis"><img src="${AVATAR.listener}" alt="">${I.swap}<img src="${AVATAR.talker}" alt=""></div>
        <h3>Swap roles</h3>
        <p>You're now the <b>${roleName(p.role)}</b>.<br>Same scenario, new perspective.</p>
      </div>
      <button class="btn primary ${S.ready.has(p.side) ? 'waiting' : ''}" data-act="ready">${S.ready.has(p.side) ? 'Ready ✓' : 'Ready for round 2'}</button>
      <div class="ready-state">${S.ready.has(p.side) ? `Waiting for ${p.partnerName}…` : ''}</div>
    </div>${links(true)}`,

  // Private debrief: rate observable skills (slide 9). Ratings only add bonus points.
  debrief: (p) => `${topbar('Debrief')}
    <div class="body">
      ${progress(4)}
      ${note(`Your ratings stay private and only add bonus points for ${p.partnerName}. Only your tip is shared.`)}
      <div class="q">How did ${p.partnerName} do as the Listener?</div>
      ${SKILLS.map(([k, label]) => `<div class="skill"><span>${label}</span><div class="seg3">${SCALE.map((t, i) =>
        `<button class="${p.rate[k] === i ? 'on' : ''}" data-act="rate" data-k="${k}" data-v="${i}">${t}</button>`).join('')}</div></div>`).join('')}
      <div class="label">A tip for ${p.partnerName} · shared</div>
      <textarea class="fb" placeholder="What worked, or one thing to try next time?">${esc(p.tip)}</textarea>
      <hr>
      <div class="pts"><div><small>Base points</small><b>${BASE_POINTS}</b></div><div><small>Rating bonus</small><b>+0–12</b></div>
        <div class="fine">From ${p.partnerName}'s ratings of you. Ratings never deduct points.</div></div>
      <div class="row2"><button class="btn primary" data-act="save">Save debrief</button><button class="btn" data-act="save">Skip</button></div>
    </div><div style="height:26px"></div>`,

  // One voluntary real-world step (the judges' "digital → real-world support" point).
  action: (p) => `${topbar('One real-world step')}
    <div class="body">
      <div class="h1">Try one thing this week?</div>
      <p class="lead">Only if a suitable moment comes up. It's your choice, and you can skip.</p>
      ${ACTIONS.map((a, i) => `<button class="pick ${p.pick === i ? 'on' : ''}" data-act="pick" data-v="${i}"><span class="radio"></span>${a}</button>`).join('')}
      <button class="pick ${p.pick === 3 ? 'on' : ''}" data-act="pick" data-v="3"><span class="radio"></span>Not this week</button>
      <div style="height:6px"></div>
      ${note('Saved on this phone only. We ask how it went in a week. No names or details are collected.')}
      <div style="flex:1"></div>
      <button class="btn primary" data-act="commit" ${p.pick === null ? 'disabled' : ''}>Save my step</button>
    </div><div style="height:26px"></div>`,

  points: (p) => {
    const before = p.pointsBefore || p.points;
    const total = (pt) => pt.base + pt.bonus;
    const pct = (v, max) => Math.min(100, Math.round((v / max) * 100));
    const gained = p.pointsBefore ? { base: p.points.base - before.base, bonus: p.points.bonus - before.bonus } : null;
    return `${topbar('Points & Rewards')}
    <div class="body">
      <div class="hero"><div><small>YOUR POINTS</small><div class="big" data-count="${before.base}:${p.points.base}">${before.base}</div><span>Base points</span></div>
        <div class="side"><b data-count="${before.bonus}:${p.points.bonus}" data-prefix="+">+${before.bonus}</b><span>Rating bonus</span>
        <span><b style="font-size:16px">${p.points.rounds}</b> rounds done</span></div></div>
      ${gained ? `<div><span class="gain">This session: +${gained.base} base · +${gained.bonus} rating bonus</span></div>` : ''}
      <div class="label">Rewards · proposed</div>
      <div class="reward"><div class="top">Tier 2 · Vouchers<span>${total(p.points)} / 500</span></div><div class="bar"><i data-w="${pct(total(p.points), 500)}" style="width:${pct(total(before), 500)}%"></i></div></div>
      <div class="reward"><div class="top">Tier 1 · Laptop<span>${total(p.points)} / 1500</span></div><div class="bar"><i data-w="${pct(total(p.points), 1500)}" style="width:${pct(total(before), 1500)}%"></i></div></div>
      <div class="label">Fair use</div>
      <div class="reward plain"><p>Up to ${LIMIT.sessions} sessions per 5-hour window, including at most ${LIMIT.friend} in Friend Mode. Base points are kept if anyone taps Decline.</p></div>
    </div>${links(false)}`;
  },

  guide: (p) => `${topbar('Find Support')}
    <div class="body scroll"><div class="guide">${guideInner(p)}</div></div>`,

  ended: () => `${topbar('Practice ended')}
    <div class="body"><div class="wait"><h3>The practice has ended</h3>
      <p>No reason needed. Your base points are kept.</p>
      <p class="small">If something real came up, national mindline 1771 is there 24/7.</p></div>
      <button class="btn primary" data-act="home" style="margin-bottom:6px">Back to start</button></div>${links(false)}`,
};

// ---------------------------------------------------------------- rendering
function render(side, dir = 'fwd') {
  const p = P[side];
  const scr = screenEl(side);
  scr.classList.remove('kb');
  const bar = p.screen === 'home' ? '' : status();
  scr.innerHTML = `<div class="view ${dir}">${bar}${VIEWS[p.screen](p)}</div>${keyboardHtml()}`;
  if (p.screen === 'chat') { p.shown = 0; renderMsgs(side); }
  if (p.screen === 'points') animatePoints(side);
}
const go = (side, screen, dir) => { P[side].screen = screen; render(side, dir); if (screen === 'guide') syncChips(side); };

// Keep each selected filter chip in view after the guide re-renders (rows scroll sideways).
function syncChips(side) {
  screenEl(side).querySelectorAll('.chips').forEach((row) => {
    const on = row.querySelector('.on');
    row.style.scrollBehavior = 'auto';
    row.scrollLeft = on ? Math.max(0, on.offsetLeft - row.offsetLeft - 60) : 0;
    row.style.scrollBehavior = '';
  });
}
const goBoth = (screen) => { go('a', screen); go('b', screen); };

// Append only new messages so earlier bubbles do not re-animate.
function renderMsgs(side) {
  const p = P[side];
  const box = q(side, '.msgs');
  if (!box) return;
  S.msgs.slice(p.shown).forEach((m) => {
    const me = m.from === side;
    box.insertAdjacentHTML('beforeend',
      `<div class="msg ${me ? 'me' : ''}"><div class="who">${me ? 'YOU' : p.partnerName}</div><div class="txt">${esc(m.text)}</div></div>`);
  });
  p.shown = S.msgs.length;
  renderHint(side);
  box.scrollTop = box.scrollHeight;
}

// AI Hint · mock, for the Listener: an opening line first, then "reflect before you suggest"
// each time the Talker has spoken and the Listener has not replied yet.
function renderHint(side) {
  const p = P[side];
  const slot = q(side, '.hint-slot');
  if (!slot) return;
  const last = S.msgs.at(-1);
  const show = p.role === 'listener' && !S.paused && (!last || last.from !== side);
  const kind = S.msgs.length ? 'reflect' : 'open';
  if (show && slot.dataset.kind !== kind) {
    slot.dataset.kind = kind;
    slot.innerHTML = `<div class="hint"><div class="row"><span class="tag">${I.spark} AI HINT · MOCK</span>
      <button class="use" data-act="hint">Use hint</button></div><p>${HINTS[kind].tip} Try: "${HINTS[kind].text}"</p></div>`;
  } else if (!show) {
    slot.dataset.kind = '';
    slot.innerHTML = '';
  }
}

function showFilter(side, html) {
  const slot = q(side, '.filter-slot');
  if (slot) slot.innerHTML = `<div class="filter"><div class="row"><span class="tag">${I.shield} AI FILTER · MOCK</span><b>Not sent</b></div>${html}</div>`;
}
function clearFilter(side) { const slot = q(side, '.filter-slot'); if (slot) slot.innerHTML = ''; }

function updateTimers() {
  document.querySelectorAll('.timer .t').forEach((el) => { el.textContent = mmss(S.timer); });
  document.querySelectorAll('.tbar i').forEach((el) => { el.style.width = `${((S.total - S.timer) / S.total) * 100}%`; });
}

function animatePoints(side) {
  setTimeout(() => {
    screenEl(side).querySelectorAll('.bar i').forEach((bar) => { bar.style.width = bar.dataset.w + '%'; });
  }, 300);
  screenEl(side).querySelectorAll('[data-count]').forEach((el) => {
    const [from, to] = el.dataset.count.split(':').map(Number);
    const prefix = el.dataset.prefix || '';
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0 - 300) / 1200);
      el.textContent = prefix + Math.round(from + (to - from) * Math.max(0, k));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function overlay(side, title, text, cls = '') {
  screenEl(side).insertAdjacentHTML('beforeend',
    `<div class="overlay ${cls}"><div class="box">${I.clock.replace('16', '34').replace('16', '34')}<h3>${title}</h3><p>${text}</p></div></div>`);
}

// A bottom sheet. Tapping the dimmed backdrop closes it unless `locked` is set.
function sheet(side, html, locked = false) {
  const scr = screenEl(side);
  scr.querySelector('.sheet-wrap')?.remove();
  scr.insertAdjacentHTML('beforeend',
    `<div class="sheet-wrap"><div class="overlay" ${locked ? '' : 'data-act="close"'}></div><div class="sheet"><div class="grab"></div>${html}</div></div>`);
}
const closeSheet = (side) => screenEl(side).querySelector('.sheet-wrap')?.remove();

// ---------------------------------------------------------------- phone dynamics
// A simple on-screen keyboard: slides up while typing and lights up each key pressed.
function keyboardHtml() {
  const row = (keys) => `<div class="kb-row">${keys}</div>`;
  const keys = (str) => [...str].map((c) => `<span class="key" data-k="${c}">${c}</span>`).join('');
  return `<div class="kb-pad">${row(keys('qwertyuiop'))}${row(keys('asdfghjkl'))}
    ${row(`<span class="key wide">⇧</span>${keys('zxcvbnm')}<span class="key wide">⌫</span>`)}
    ${row('<span class="key wide">123</span><span class="key space" data-k=" ">space</span><span class="key ret">return</span>')}</div>`;
}
function showKeyboard(side) {
  screenEl(side).classList.add('kb');
  const box = q(side, '.msgs');
  if (box) setTimeout(() => { box.scrollTop = box.scrollHeight; }, 300);
}
function hideKeyboard(side) { screenEl(side).classList.remove('kb'); }
function pressKey(side, ch) {
  const key = screenEl(side).querySelector(`.key[data-k="${ch === ' ' ? ' ' : ch.toLowerCase()}"]`);
  if (!key) return;
  key.classList.add('hit');
  setTimeout(() => key.classList.remove('hit'), 110);
}

// A notification banner that drops in from the top of the phone.
function banner(side, title, text) {
  const scr = screenEl(side);
  scr.querySelector('.banner')?.remove();
  scr.insertAdjacentHTML('beforeend',
    `<div class="banner"><span class="ic">${I.heart}</span><div><b>MindAlly · ${title}</b><span>${text}</span></div></div>`);
  const el = scr.querySelector('.banner');
  setTimeout(() => el.classList.add('out'), 2300);
  setTimeout(() => el.remove(), 2800);
}

// ---------------------------------------------------------------- session flow
// Session limits from slide 15: 5 per five-hour window, at most 2 in Friend Mode.
function limitMessage(side) {
  const p = P[side];
  if (p.sessions.used >= LIMIT.sessions) return `You've used ${LIMIT.sessions} of ${LIMIT.sessions} sessions in this 5-hour window. Take a break; the limit resets when the window ends.`;
  if (p.mode === 'friend' && p.sessions.friend >= LIMIT.friend) return `Friend Mode is limited to ${LIMIT.friend} sessions per window to keep rewards fair. Try Random Mode, or come back later.`;
  return '';
}
function checkLimit(side) {
  const msg = limitMessage(side);
  if (msg) sheet(side, `<div class="label" style="margin-top:0">Session limit</div><p class="sheet-p">${msg}</p><button class="btn primary" data-act="close">OK</button>`);
  return !msg;
}

// Both learners are waiting: match them, then open the safety check.
function match(mode) {
  if (S.matching) return;
  S.matching = true;
  setTimeout(() => {
    ['a', 'b'].forEach((s) => {
      const p = P[s];
      p.matched = true; p.hosting = false; p.mode = mode;
      p.sessions.used += 1;
      if (mode === 'friend') p.sessions.friend += 1;
      p.agreed = {}; p.rate = {}; p.tip = ''; p.saved = false; p.pick = null; p.bonusIn = 0; p.pointsBefore = null;
      render(s);
      banner(s, 'Partner found', `You're paired with ${p.partnerName}.`);
    });
    S.room = null;
    setTimeout(() => {
      S.waiting.clear(); S.briefed.clear(); S.ready.clear(); S.matching = false;
      S.total = P.a.dur * 60; S.timer = S.total;
      goBoth('brief');
    }, MATCH_HOLD);
  }, 900);
}

function startTick() {
  clearInterval(S.tick);
  S.tick = setInterval(() => {
    if (S.paused) return;
    S.timer = Math.max(0, S.timer - 1);
    updateTimers();
    if (!S.timer) endRound();
  }, 1000);
}

function startRound(n) {
  S.round = n; S.timer = S.total; S.msgs = []; S.ready.clear(); S.paused = false;
  goBoth('chat');
  startTick();
}

function endRound() {
  clearInterval(S.tick);
  if (S.round === 1) {
    ['a', 'b'].forEach((s) => overlay(s, "Time's up", 'Round 1 complete. Next: swap roles.'));
    setTimeout(() => {
      ['a', 'b'].forEach((s) => { P[s].role = P[s].role === 'listener' ? 'talker' : 'listener'; });
      S.timer = S.total;
      goBoth('swap');
    }, 1800);
  } else {
    ['a', 'b'].forEach((s) => overlay(s, 'Both rounds complete', 'Chat history is deleted. Time for a private debrief.'));
    setTimeout(() => goBoth('debrief'), 1800);
  }
}

// Demo shortcut: run the countdown down fast instead of waiting five minutes.
function fastForwardTimer() {
  clearInterval(S.tick);
  S.paused = false;
  const stepSize = Math.ceil(S.total / 33);
  S.tick = setInterval(() => {
    S.timer = Math.max(0, S.timer - stepSize);
    updateTimers();
    if (!S.timer) endRound();
  }, 25);
}

// Every message passes the safety check before it is sent (slide 15).
function sendMessage(side) {
  const box = q(side, '.composer textarea');
  const text = box.value.trim();
  if (!text) return;
  const result = checkMessage(text, P[side].role);
  if (result.kind === 'block') {
    showFilter(side, `<p>${result.reason}</p><small>${result.tip}</small>`);
    return;
  }
  if (result.kind === 'crisis') {
    box.value = '';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    crisisPause(side);
    return;
  }
  clearFilter(side);
  S.msgs.push({ from: side, text });
  box.value = '';
  box.classList.remove('tall');
  box.blur();
  hideKeyboard(side);
  q(side, '.send').classList.remove('ready');
  setTyping(other(side), false);
  ['a', 'b'].forEach(renderMsgs);
}

// Possible crisis: pause both phones, offer real help to the sender, let them resume a false alarm.
function crisisPause(side) {
  S.paused = true;
  hideKeyboard(side);
  ['a', 'b'].forEach(renderHint);
  overlay(other(side), 'Practice paused', 'Your partner is viewing a safety message. The timer is paused.', 'pause-ov');
  crisisSheet(side);
}
// Locked sheet: the learner must choose to get help, resume or end the practice.
function crisisSheet(side) {
  sheet(side, `<div class="crisis">
      <div class="label" style="margin-top:0">${I.shield} Safety check · AI-assisted (mock)</div>
      <h3>We've paused the practice</h3>
      <p>Your message mentioned hurting yourself. If any of this is real for you, you don't have to handle it alone.</p>
      <a class="cbig" href="tel:1771">Call national mindline 1771 · 24/7</a>
      <div class="cpair"><a href="https://wa.me/6566691771" target="_blank" rel="noopener">WhatsApp 6669 1771</a><a href="tel:1767">SOS 1767</a></div>
      <button class="btn" data-act="crisisguide" style="margin-top:10px">${I.buoy} See all support options</button>
      <hr>
      <div class="row2b"><button class="btn primary" data-act="resume">It was fictional · resume</button><button class="btn danger" data-act="decline">End practice</button></div>
    </div>`, true);
}

function setTyping(side, on) {
  q(side, '.typing')?.classList.toggle('on', on);
}

// ---------------------------------------------------------------- actions (data-act="...")
const ACT = {
  mode: (side, el) => { P[side].mode = el.dataset.val; render(side); },
  role: (side, el) => { P[side].role = el.dataset.val; render(side); },
  dur: (side, el) => { P[side].dur = Number(el.dataset.v); render(side); },
  practise: (side) => go(side, 'pairing'),
  rewards: (side) => { P[side].pointsBefore = null; go(side, 'points'); },
  guide: (side) => go(side, 'guide'),
  forum: (side) => sheet(side, `<div class="label" style="margin-top:0">Community forum · later phase</div>
      <p class="sheet-p">A moderated space to share experiences, learn peer-support tips from other users, and tell the team about bugs.
      It launches only with trained moderators, community rules and a reporting process.</p>
      <button class="btn primary" data-act="close">OK</button>`),

  // Random Mode: wait for another Random Mode learner.
  find: (side) => {
    if (!checkLimit(side)) return;
    const p = P[side];
    p.matched = false; p.hosting = false;
    S.waiting.add(side);
    go(side, 'waiting');
    const o = other(side);
    if (S.waiting.has(o) && P[o].mode === 'random' && !P[o].hosting) match('random');
  },
  // Friend Mode: create a room code the friend enters on their phone.
  room: (side) => {
    if (!checkLimit(side)) return;
    const p = P[side];
    S.room = { code: 'MA-4827', host: side };
    p.matched = false; p.hosting = true;
    S.waiting.add(side);
    go(side, 'waiting');
  },
  code: (side) => sheet(side, `<div class="label" style="margin-top:0">Join a friend's room</div>
      <input class="codein" maxlength="7" placeholder="e.g. MA-4827" autocomplete="off">
      <div class="code-err"></div>
      <button class="btn primary" data-act="join">Join room</button>`),
  join: (side) => {
    const val = q(side, '.codein').value.trim().toUpperCase();
    if (!S.room || S.room.host === side || val !== S.room.code) {
      q(side, '.code-err').textContent = 'No open room with that code. Check it with your friend.';
      return;
    }
    P[side].mode = 'friend';
    closeSheet(side);
    if (!checkLimit(side)) return;
    P[side].matched = false;
    S.waiting.add(side);
    go(side, 'waiting');
    match('friend');
  },
  cancel: (side) => {
    S.waiting.delete(side);
    if (S.room?.host === side) S.room = null;
    P[side].hosting = false;
    go(side, 'pairing', 'back');
  },

  agree: (side, el) => {
    const p = P[side];
    p.agreed[el.dataset.k] = !p.agreed[el.dataset.k];
    el.classList.toggle('on', p.agreed[el.dataset.k]);
    q(side, '[data-act="brief"]').disabled = !(p.agreed.fictional && p.agreed.tools);
  },
  brief: (side, el) => {
    if (el.disabled || S.briefed.has(side)) return;
    S.briefed.add(side);
    render(side);
    if (S.briefed.size === 2) setTimeout(() => goBoth('scenario'), 500);
  },
  ready: (side) => {
    S.ready.add(side);
    render(side);
    if (S.ready.size === 2) setTimeout(() => startRound(P[side].screen === 'swap' ? 2 : 1), 400);
  },
  hint: (side) => {
    const box = q(side, '.composer textarea');
    box.value = HINTS[S.msgs.length ? 'reflect' : 'open'].text;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  },
  send: (side) => sendMessage(side),
  resume: (side) => {
    S.paused = false;
    closeSheet(side);
    screenEl(other(side)).querySelector('.pause-ov')?.remove();
    showFilter(side, '<p>Practice resumed. Your message was not sent.</p><small>MindAlly scenarios stay away from self-harm. Rephrase to keep practising.</small>');
    ['a', 'b'].forEach(renderHint);
  },

  rate: (side, el) => {
    P[side].rate[el.dataset.k] = Number(el.dataset.v);
    el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
  },
  save: (side) => {
    const p = P[side];
    p.tip = q(side, '.fb').value.trim();
    p.saved = true;
    // Ratings only add points: each "Yes" adds 4 and each "Partly" adds 2 for the partner.
    const sum = SKILLS.reduce((t, [k]) => t + (p.rate[k] || 0), 0);
    P[other(side)].bonusIn = sum * 2;
    const theirs = P[other(side)];
    if (p.tip && theirs.screen !== 'debrief') banner(other(side), `New tip from ${theirs.partnerName}`, 'Open it after your debrief.');
    go(side, 'action');
  },
  pick: (side, el) => {
    const p = P[side];
    p.pick = Number(el.dataset.v);
    q(side, '.view').querySelectorAll('.pick').forEach((b) => b.classList.toggle('on', b === el));
    q(side, '[data-act="commit"]').disabled = false;
  },
  commit: (side) => {
    const p = P[side];
    if (p.pick === null) return;
    p.action = p.pick < ACTIONS.length ? ACTIONS[p.pick] : null;
    p.follow = null;
    persist(side);
    p.pointsBefore = { ...p.points };
    p.points = { base: p.points.base + BASE_POINTS, bonus: p.points.bonus + p.bonusIn, rounds: p.points.rounds + 2 };
    const theirs = P[other(side)];
    if (theirs.saved && theirs.tip) showTip(side, theirs.tip);
    else go(side, 'points');
  },
  points: (side) => go(side, 'points'),

  fu: (side, el) => {
    const p = P[side];
    const v = el.dataset.v;
    p.follow = v === 'yes' ? { stage: 'what' } : { stage: 'done', answer: v };
    persist(side);
    render(side);
  },
  fu2: (side, el) => {
    P[side].follow = { stage: 'done', answer: DID[Number(el.dataset.v)] };
    persist(side);
    render(side);
  },
  fuclose: (side) => { P[side].follow = { ...P[side].follow, hidden: true }; persist(side); render(side); },

  filt: (side, el) => {
    P[side].f[el.dataset.k] = el.dataset.v;
    const box = q(side, '.guide');
    if (box) box.innerHTML = guideInner(P[side]);
    syncChips(side);
  },
  share: (side, el) => {
    const s = SUPPORT[Number(el.dataset.i)];
    navigator.clipboard?.writeText(`${s.name}: ${s.url}`).catch(() => {});
    banner(side, 'Link copied', `Send ${s.name} to a friend who wants it.`);
  },

  decline: () => {
    clearInterval(S.tick);
    S.paused = false;
    S.waiting.clear(); S.ready.clear(); S.briefed.clear();
    goBoth('ended');
  },
  home: () => { ['a', 'b'].forEach((s) => go(s, 'home', 'back')); },
  // Back: leave pairing, points or Find Support for Home. In a live session, Decline is the way out.
  back: (side) => {
    const scr = P[side].screen;
    if (['pairing', 'points', 'guide', 'ended'].includes(scr)) go(side, 'home', 'back');
    else if (scr === 'waiting') ACT.cancel(side);
    else if (scr === 'action') banner(side, 'Pick “Not this week” to skip', 'Then tap Save my step.');
    else banner(side, 'Use Decline to leave', 'It ends the practice. Your base points are kept.');
  },
  report: (side) => sheet(side, `<div class="label" style="margin-top:0">Report</div>
      <p class="sheet-p">Thanks. A human moderator reviews every report. Automated flags can only warn, pause or end a session.
      You can keep practising or Decline at any time.</p>
      <button class="btn primary" data-act="close">Close</button>`),
  // During practice Find Support opens as a sheet so the session is not lost.
  support: (side) => {
    sheet(side, `<div class="label" style="margin-top:0">Find Support</div>
      <div class="guide-wrap"><div class="guide">${guideInner(P[side])}</div></div>
      <button class="btn primary" data-act="close" style="margin-top:10px">Close</button>`);
    syncChips(side);
  },
  crisisguide: (side) => {
    sheet(side, `<div class="label" style="margin-top:0">Find Support</div>
      <div class="guide-wrap"><div class="guide">${guideInner(P[side])}</div></div>
      <button class="btn primary" data-act="crisisback" style="margin-top:10px">Back</button>`, true);
    syncChips(side);
  },
  crisisback: (side) => crisisSheet(side),
  close: (side) => closeSheet(side),
};

function showTip(side, text) {
  go(side, 'action');
  sheet(side, `<div class="label" style="margin-top:0">Tip from ${P[side].partnerName}</div>
    <div class="quote">"${esc(text)}"</div>
    ${note(`${P[side].partnerName}'s private ratings added +${P[side].bonusIn} bonus points.`)}
    <div style="height:14px"></div>
    <button class="btn primary" data-act="points">See my points</button>`);
}

// ---------------------------------------------------------------- wiring
['a', 'b'].forEach((side) => {
  const scr = screenEl(side);
  scr.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act]) ACT[el.dataset.act](side, el);
  });
  scr.addEventListener('focusin', (e) => { if (e.target.tagName === 'TEXTAREA') showKeyboard(side); });
  scr.addEventListener('focusout', (e) => { if (e.target.tagName === 'TEXTAREA' && !DEMO) hideKeyboard(side); });
  scr.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA') pressKey(side, e.key);
    if (e.target.classList.contains('codein') && e.key === 'Enter') ACT.join(side);
  });
  scr.addEventListener('input', (e) => {
    if (!e.target.closest('.composer')) return;
    const hasText = e.target.value.trim().length > 0;
    e.target.classList.toggle('tall', e.target.value.length > 34); // grow the box for longer replies
    q(side, '.send').classList.toggle('ready', hasText);
    setTyping(other(side), hasText);
  });
});

function fit() {
  const stage = document.getElementById('stage');
  const k = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `scale(${k})`;
  stage.style.left = `${(innerWidth - 1920 * k) / 2}px`;
  stage.style.top = `${(innerHeight - 1080 * k) / 2}px`;
}
addEventListener('resize', fit);
fit();
addEventListener('keydown', (e) => {
  const typing = ['TEXTAREA', 'INPUT'].includes(e.target.tagName);
  if (!typing && e.key.toLowerCase() === 't' && P.a.screen === 'chat') fastForwardTimer();
});

// ---------------------------------------------------------------- centre narration panel
// One part per feature group; deck slide numbers refer to Team Minder's MindAlly Presentation.
const PARTS = {
  1: { label: 'Function 1 · Slides 7–8', title: 'Pair up safely', steps: ['Mode, role and round length', 'Matched with a partner', 'Safety check before every role-play'] },
  2: { label: 'Function 1 · Slide 8', title: 'Role-play with AI hints', steps: ['Same fictional scenario', 'AI Hint suggests an opening', 'Reflect before you suggest'] },
  3: { label: 'Safety · Slide 15', title: 'Safety filter', steps: ['Real details are blocked', 'Crisis words pause the session', 'Real? 1771. Fictional? Resume.'] },
  4: { label: 'Function 1 · Slide 9', title: 'Swap, debrief, act', steps: ['Swap roles for round 2', 'Rate observable skills privately', 'Choose one real-world step'] },
  5: { label: 'Function 2 · Slides 10–11', title: 'Find Support & follow-up', steps: ['Simple filters, real services', 'Share a link with a friend', '1-week check-in on Home'] },
};
function setPart(n) {
  document.getElementById('slide-no').textContent = PARTS[n].label;
  document.getElementById('slide-title').textContent = PARTS[n].title;
  document.getElementById('steps').innerHTML = PARTS[n].steps
    .map((s, i) => `<li><span class="dot">${i + 1}</span>${s}</li>`).join('');
}
function setStep(i, text) {
  document.querySelectorAll('#steps li').forEach((li, j) => {
    li.className = j < i ? 'done' : j === i ? 'active' : '';
  });
  const cap = document.getElementById('caption');
  cap.classList.add('fading');
  setTimeout(() => { cap.innerHTML = text; cap.classList.remove('fading'); }, 220);
}

// ---------------------------------------------------------------- scripted demo (parts 1–5)
// Times are seconds from the start of part 1. Each part starts at PART_START, so any part can be
// replayed on its own with ?demo=1&from=N.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let T0 = 0;
let DEMO = false;
const at = (t) => sleep(Math.max(0, T0 + t * 1000 - performance.now()));
const PART_START = { 1: 0, 2: 15, 3: 34, 4: 48, 5: 65 };
const DEMO_END = 78;
window.__marks = {};
const mark = (name) => { window.__marks[name] = performance.timeOrigin + performance.now(); };

function focusPhone(side) {
  document.querySelectorAll('.phone').forEach((ph) => ph.classList.toggle('focus', ph.id === `phone-${side}`));
}
function ripple(side, el) {
  const scr = screenEl(side);
  const r = el.getBoundingClientRect();
  const s = scr.getBoundingClientRect();
  const k = s.width / 390;
  const dot = document.createElement('div');
  dot.className = 'tap';
  dot.style.left = `${(r.left + r.width / 2 - s.left) / k}px`;
  dot.style.top = `${(r.top + r.height / 2 - s.top) / k}px`;
  scr.appendChild(dot);
  setTimeout(() => dot.remove(), 700);
}
// A scripted tap: ripple + press-down effect, then the real click handler runs.
async function tap(side, sel) {
  const el = q(side, sel);
  if (!el) { console.warn('demo: missing', side, sel); return; }
  const row = el.closest('.chips');
  if (row) row.scrollLeft = Math.max(0, el.offsetLeft - row.offsetLeft - 60); // bring the chip into view
  focusPhone(side);
  ripple(side, el);
  el.classList.add('pressed');
  await sleep(250);
  el.classList.remove('pressed');
  el.click();
}
// Scripted typing: the keyboard slides up and each key lights up as it is "pressed".
async function typeText(side, sel, text, cps = 22) {
  const el = q(side, sel);
  focusPhone(side);
  el.focus({ preventScroll: true });
  showKeyboard(side);
  await sleep(300);
  for (const ch of text) {
    el.value += ch;
    pressKey(side, ch);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(1000 / cps);
  }
}
function clearBox(side) {
  const box = q(side, '.composer textarea');
  box.value = '';
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

async function part1() {
  await at(0); mark('p1');
  setPart(1);
  setStep(0, 'Ari wants a quick practice before a real conversation.');
  await at(0.8); await tap('a', '[data-act="practise"]');
  await at(2.0); await tap('a', '[data-val="random"]');
  setStep(0, 'Ari picks <b>Random Mode</b>, the <b>Listener</b> role and 5-minute rounds. Session limits are shown.');
  await at(2.6); await tap('a', '[data-val="listener"]');
  await at(3.6); await tap('a', '[data-act="find"]');
  await at(4.6); await tap('b', '[data-act="practise"]');
  setStep(1, 'Another learner joins as the <b>Talker</b>.');
  await at(5.6); await tap('b', '[data-val="random"]');
  await at(6.1); await tap('b', '[data-val="talker"]');
  await at(6.8); await tap('b', '[data-act="find"]');
  await at(8.0); focusPhone(null);
  setStep(1, 'Matched!');
  await at(10.4);
  setStep(2, 'Both agree to keep it fictional and know where <b>Decline</b>, <b>Report</b> and <b>Find Support</b> are.');
  await tap('a', '[data-k="fictional"]');
  await at(11.0); await tap('a', '[data-k="tools"]');
  await at(11.6); await tap('a', '[data-act="brief"]');
  await at(12.2); await tap('b', '[data-k="fictional"]');
  await at(12.7); await tap('b', '[data-k="tools"]');
  await at(13.2); await tap('b', '[data-act="brief"]');
  await at(14.0); focusPhone(null);
}

async function part2() {
  await at(15); mark('p2');
  setPart(2);
  setStep(0, 'Both see the same fictional scenario and their own role.');
  await at(16.5); await tap('a', '[data-act="ready"]');
  await at(17.2); await tap('b', '[data-act="ready"]');
  await at(18.5);
  setStep(1, '<b>AI Hint</b> suggests a gentle opening that asks permission.');
  q('a', '.hint')?.classList.add('pulse');
  await at(19.5); await tap('a', '[data-act="hint"]');
  await at(20.3); await tap('a', '[data-act="send"]');
  await at(21.0);
  await typeText('b', '.composer textarea', "Yeah, now's okay. I've been finding it hard to keep up, honestly.", 26);
  await at(24.2); await tap('b', '[data-act="send"]');
  await at(25.0);
  setStep(2, '<b>Reflect before you suggest</b>, then offer a choice: talk now, or space.');
  await tap('a', '[data-act="hint"]');
  await at(26.0);
  await typeText('a', '.composer textarea', ' Want to talk about it, or would you rather have some space for now?', 28);
  await at(29.6); await tap('a', '[data-act="send"]');
  await at(30.2);
  await typeText('b', '.composer textarea', 'Space for now, but thanks for asking.', 28);
  await at(32.2); await tap('b', '[data-act="send"]');
  await at(33.0); focusPhone(null);
}

async function part3() {
  await at(34); mark('p3');
  setPart(3);
  setStep(0, 'The filter checks every message <b>before</b> it is sent. Real personal details are held back.');
  await typeText('b', '.composer textarea', 'Text me at 9123 4567 later', 26);
  await at(35.8); await tap('b', '[data-act="send"]');
  await at(38.0); clearBox('b');
  setStep(1, 'Words that suggest real risk <b>pause the role-play</b> on both phones.');
  await typeText('b', '.composer textarea', 'Honestly sometimes I just want to die.', 26);
  await at(40.4); await tap('b', '[data-act="send"]');
  await at(41.8);
  setStep(2, 'If it is real, <b>national mindline 1771</b> is one tap away. A false alarm can be dismissed.');
  await at(44.6); await tap('b', '[data-act="resume"]');
  await at(46.5); focusPhone(null);
}

async function part4() {
  await at(48); mark('p4');
  setPart(4);
  setStep(0, 'When the timer ends, both <b>swap roles</b> to feel both sides.');
  focusPhone(null); fastForwardTimer();
  await at(51.2); await tap('a', '[data-act="ready"]');
  await at(51.6); await tap('b', '[data-act="ready"]');
  await at(52.6); focusPhone(null); fastForwardTimer();
  await at(55.6);
  setStep(1, 'Each learner privately rates <b>observable skills</b>. Ratings only add points.');
  await tap('b', '[data-k="listen"][data-v="2"]');
  await at(56.0); await tap('b', '[data-k="respect"][data-v="2"]');
  await at(56.4); await tap('b', '[data-k="next"][data-v="1"]');
  await at(56.9);
  await typeText('b', '.fb', 'Your opening question made it easy to say no. Pause a bit longer after it.', 42);
  await at(59.2); hideKeyboard('b');
  await at(59.4); await tap('b', '[data-act="save"]');
  await at(59.8); await tap('a', '[data-k="listen"][data-v="2"]');
  await at(60.1); await tap('a', '[data-k="respect"][data-v="2"]');
  await at(60.4); await tap('a', '[data-k="next"][data-v="2"]');
  await at(60.8); await tap('a', '[data-act="save"]');
  await at(61.3);
  setStep(2, 'Ari picks <b>one voluntary step</b> to try in real life this week, then reads the partner\'s tip.');
  await tap('a', '[data-act="pick"][data-v="0"]');
  await at(62.3); await tap('a', '[data-act="commit"]');
  await at(63.0); await tap('b', '[data-act="pick"][data-v="2"]');
  await at(63.6); await tap('b', '[data-act="commit"]');
}

async function part5() {
  await at(65); mark('p5');
  setPart(5);
  setStep(0, '<b>Find Support</b>: 24/7 lines first, then a few simple filters with colour-coded, real services.');
  await tap('a', '[data-act="points"]');
  await at(66.4); await tap('a', '[data-act="back"]');
  await at(67.0); await tap('a', '[data-act="guide"]');
  await at(68.0); await tap('a', '[data-k="status"][data-v="uni"]');
  await at(68.8); await tap('a', '[data-k="cost"][data-v="free"]');
  await at(69.6); await tap('a', '[data-k="inst"][data-v="NUS"]');
  await at(70.6);
  setStep(1, 'One tap shares an official link with a friend who wants it.');
  await tap('a', '[data-act="share"]');
  await at(72.6);
  setStep(2, 'A week later, an optional check-in asks: <i>did a suitable opportunity arise?</i>');
  await tap('a', '[data-act="back"]');
  await at(74.0); await tap('a', '[data-act="fu"][data-v="yes"]');
  await at(75.4); await tap('a', '[data-act="fu2"][data-v="0"]');
  await at(76.5); focusPhone(null);
  await at(DEMO_END); mark('end');
}

// Put both phones into the state where a later part begins, so a part can be replayed on its own.
function setupFor(part) {
  if (part === 1) return;
  P.a.role = 'listener'; P.b.role = 'talker';
  S.total = 300; S.timer = 300;
  if (part === 2) { goBoth('scenario'); return; }
  if (part <= 4) {
    startRound(1);
    S.msgs = [
      { from: 'a', text: HINTS.open.text },
      { from: 'b', text: "Yeah, now's okay. I've been finding it hard to keep up, honestly." },
      { from: 'a', text: `${HINTS.reflect.text} Want to talk about it, or would you rather have some space for now?` },
      { from: 'b', text: 'Space for now, but thanks for asking.' },
    ];
    ['a', 'b'].forEach((s) => { P[s].shown = 0; renderMsgs(s); });
    return;
  }
  P.a.action = ACTIONS[0]; P.a.follow = null;
  P.b.saved = true; P.b.tip = 'Your opening question made it easy to say no. Pause a bit longer after it.';
  P.a.bonusIn = 10; P.a.pick = 0;
  ACT.commit('a');
}

async function demo(from = 1) {
  DEMO = true;
  MATCH_HOLD = 1800;
  P.a.action = null; P.a.follow = null; P.b.action = null; P.b.follow = null;
  ['a', 'b'].forEach((s) => render(s));
  setupFor(from);
  T0 = performance.now() - PART_START[from] * 1000;
  const parts = [part1, part2, part3, part4, part5];
  for (let n = from; n <= 5; n++) await parts[n - 1]();
  window.__done = true;
}

// ---------------------------------------------------------------- still screenshots for slides
// ?shot=pairing|roleplay|crisis|debrief|support puts both phones in a fixed state.
// tools/shots.ps1 captures each one with headless Edge into out/screens/.
function shot(name) {
  DEMO = true; // never save anything from a screenshot run
  P.a.role = 'listener'; P.b.role = 'talker';
  const chat = (msgs, timer = 262) => {
    startRound(1); clearInterval(S.tick);
    S.timer = timer; S.msgs = msgs;
    ['a', 'b'].forEach((s) => { P[s].shown = 0; render(s); });
    updateTimers();
  };
  const opening = [{ from: 'a', text: HINTS.open.text }, { from: 'b', text: "Yeah, now's okay. I've been finding it hard to keep up, honestly." }];
  if (name === 'pairing') {
    setPart(1); setStep(2, 'Pick a mode, role and round length, then pass a quick safety check before every role-play.');
    go('a', 'pairing');
    P.b.agreed = { fictional: true }; go('b', 'brief');
  } else if (name === 'roleplay') {
    setPart(2); setStep(2, '<b>AI Hint</b> suggests what to say. The <b>AI filter</b> holds real personal details before they are sent.');
    chat(opening);
    q('b', '.composer textarea').value = 'Text me at 9123 4567 later';
    showFilter('b', `<p>This looks like a phone number.</p><small>${checkMessage('9123 4567', 'talker').tip}</small>`);
  } else if (name === 'crisis') {
    setPart(3); setStep(2, 'Possible crisis words pause both phones. Real? <b>1771</b> is one tap away. Fictional? Resume.');
    chat(opening, 254);
    crisisPause('b');
  } else if (name === 'debrief') {
    setPart(4); setStep(2, 'Private skill ratings add bonus points only. Then each learner picks <b>one real-world step</b>.');
    S.total = 300; P.a.role = 'talker'; P.b.role = 'listener';
    P.a.rate = { listen: 2, respect: 2, next: 1 };
    P.a.tip = 'Your opening question made it easy to say no. Pause a bit longer after it.';
    go('a', 'debrief');
    P.b.pick = 0; go('b', 'action');
  } else if (name === 'support') {
    setPart(5); setStep(2, '<b>Find Support</b>: 24/7 lines first, simple filters, colour-coded real services. A week later, an optional check-in.');
    P.a.f = { status: 'uni', area: 'any', cost: 'free', inst: 'NUS' }; go('a', 'guide');
    P.b.action = ACTIONS[0]; P.b.follow = null; go('b', 'home');
  }
  document.body.classList.add('rec'); // hide presenter controls
}

// ---------------------------------------------------------------- start-up options
const params = new URLSearchParams(location.search);
if (params.has('reset')) ['a', 'b'].forEach((s) => localStorage.removeItem(STORE(s)));
if (!params.has('demo') && !params.has('shot')) ['a', 'b'].forEach(restore);
['a', 'b'].forEach((s) => render(s));
if (params.has('shot')) shot(params.get('shot'));
if (params.get('layout') === 'corner') document.documentElement.classList.add('corner');
if (params.has('rec')) document.body.classList.add('rec');
window.startDemo = () => demo(Math.min(5, Math.max(1, Number(params.get('from')) || 1)));
if (params.has('demo') && !params.has('rec')) {
  addEventListener('load', () => setTimeout(window.startDemo, 800));
}
