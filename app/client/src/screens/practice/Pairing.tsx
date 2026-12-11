/*
 * Before a practice starts: Pairing, the quick safety check, the room-code sheet and waiting.
 * prototype/app.js: VIEWS.pairing, VIEWS.brief, VIEWS.waiting and ACT.code.
 */
import { useRef, useState } from 'react';
import { MAX_MINUTES, MIN_MINUTES } from '../../../../server/src/protocol.ts';
import type { PracticeMode, PracticeRole, PracticeState, SessionAllowance } from '../../../../server/src/protocol.ts';
import { Note, Sheet } from '../../components.tsx';
import { Icon } from '../../icons.tsx';
import { AVATAR, roleName } from './shared.tsx';

export interface Choices {
  mode: PracticeMode;
  role: PracticeRole;
  minutes: number; // MIN_MINUTES to MAX_MINUTES
}

export function Pairing(props: {
  choices: Choices;
  onChange: (choices: Choices) => void;
  onStart: () => void;
  onEnterCode: () => void;
  connecting: boolean;
  sessions?: SessionAllowance;
}) {
  const { choices, onChange, onStart, onEnterCode, connecting, sessions } = props;
  // The server enforces the limits; this shows them first, so nobody agrees to the safety check for nothing.
  const blocked = sessions?.blocked[choices.mode] ?? null;
  const set = (patch: Partial<Choices>) => onChange({ ...choices, ...patch });

  return (
    <>
      <div className="h1">Choose how to pair</div>
      <div className="seg" role="radiogroup" aria-label="Pairing mode">
        {(['random', 'friend'] as const).map((mode) => (
          <button
            key={mode}
            role="radio"
            aria-checked={choices.mode === mode}
            className={choices.mode === mode ? 'on' : ''}
            onClick={() => set({ mode })}
          >
            {mode === 'random' ? 'Random Mode' : 'Friend Mode'}
          </button>
        ))}
      </div>

      <div className="label">Choose your role</div>
      <div className="roles" role="radiogroup" aria-label="Your role in round 1">
        {(['listener', 'talker'] as const).map((role) => (
          <button
            key={role}
            role="radio"
            aria-checked={choices.role === role}
            className={`role ${choices.role === role ? 'on' : ''}`}
            onClick={() => set({ role })}
          >
            <span className="radio" />
            <b>{roleName(role)}</b>
            <img src={AVATAR[role]} alt="" />
          </button>
        ))}
      </div>
      <hr />

      <div className="label" style={{ marginTop: 0 }}>
        Duration
      </div>
      <DurationDial minutes={choices.minutes} onChange={(minutes) => set({ minutes })} />

      <Note>Chat and timer unlock after both learners tap Ready.</Note>
      {/* Hidden on a test server with limits off: testers control that outside the app. */}
      {sessions && !sessions.limitsOff && (
        <div className="limits">
          <Icon name="clock" />
          {/* One span, so the flex row keeps the sentence together instead of splitting it into columns. */}
          <span>
            This {sessions.windowHours}-hour window: <b>{sessions.used} / {sessions.limit}</b> sessions · Friend Mode{' '}
            <b>{sessions.friendUsed} / {sessions.friendLimit}</b>
          </span>
        </div>
      )}
      {blocked && (
        <p className="err" role="status">
          {blocked}
        </p>
      )}
      <div className="pair-actions">
        <button className="btn primary" onClick={onStart} disabled={connecting || Boolean(blocked)}>
          <Icon name="users" /> {connecting ? 'Connecting…' : choices.mode === 'random' ? 'Find a partner' : 'Create a room for a friend'}
        </button>
        <button className="btn" onClick={onEnterCode} disabled={connecting || Boolean(sessions?.blocked.friend)}>
          <Icon name="hash" /> Enter a room code
        </button>
      </div>
    </>
  );
}

// Dial geometry, in SVG units: a half circle around (CX, CY) from the left end to the right end.
const CX = 140;
const CY = 140;
const R = 96;
const clampMinutes = (n: number) => Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(n)));
/** Point on the arc for a value; 0 = left end, 1 = right end. */
function arcPoint(t: number) {
  const angle = Math.PI * (1 - t);
  return { x: CX + R * Math.cos(angle), y: CY - R * Math.sin(angle) };
}

/**
 * Minutes per round: drag or tap the arc, use − / +, or the arrow keys when it has focus.
 * Built as one ARIA slider so screen readers announce "12 minutes per round".
 */
function DurationDial({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const t = (minutes - MIN_MINUTES) / (MAX_MINUTES - MIN_MINUTES);
  const dot = arcPoint(t);
  const start = arcPoint(0);
  const change = (n: number) => {
    const next = clampMinutes(n);
    if (next !== minutes) onChange(next);
  };

  // Turns a pointer position into minutes: the angle around the centre picks the spot on the arc.
  const fromPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((e.clientX - box.left) / box.width) * 280 - CX;
    const y = CY - ((e.clientY - box.top) / box.height) * 150;
    const angle = y < 0 ? (x < 0 ? Math.PI : 0) : Math.atan2(y, x); // below the arc: nearest end
    change(MIN_MINUTES + (1 - angle / Math.PI) * (MAX_MINUTES - MIN_MINUTES));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowLeft: minutes - 1, ArrowDown: minutes - 1, ArrowRight: minutes + 1, ArrowUp: minutes + 1,
      PageDown: minutes - 5, PageUp: minutes + 5, Home: MIN_MINUTES, End: MAX_MINUTES,
    };
    if (e.key in steps) {
      e.preventDefault();
      change(steps[e.key]);
    }
  };

  return (
    <div className="gauge dial">
      <div
        className="dial-face"
        role="slider"
        tabIndex={0}
        aria-label="Minutes per round"
        aria-valuemin={MIN_MINUTES}
        aria-valuemax={MAX_MINUTES}
        aria-valuenow={minutes}
        aria-valuetext={`${minutes} minutes per round`}
        onKeyDown={onKeyDown}
      >
        <svg
          ref={svg}
          width="280"
          height="150"
          viewBox="0 0 280 150"
          aria-hidden="true"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            fromPointer(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e);
          }}
        >
          <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`} className="dial-track" />
          {t > 0 && <path d={`M ${start.x} ${start.y} A ${R} ${R} 0 0 1 ${dot.x} ${dot.y}`} className="dial-fill" />}
          <circle cx={dot.x} cy={dot.y} r="11" className="dial-dot" />
        </svg>
        <div className="val" aria-hidden="true">
          <b>{minutes}</b>
          <span>Minutes</span>
        </div>
      </div>
      <button type="button" className="dial-step less" aria-label="One minute less" disabled={minutes <= MIN_MINUTES} onClick={() => change(minutes - 1)}>
        −
      </button>
      <button type="button" className="dial-step more" aria-label="One minute more" disabled={minutes >= MAX_MINUTES} onClick={() => change(minutes + 1)}>
        +
      </button>
    </div>
  );
}

/** The three promises on the safety check. Each card is the rule and its tick in one. */
const PROMISES = [
  {
    key: 'fictional',
    icon: 'mask',
    title: 'Keep it fictional',
    text: 'It’s a role-play. Leave out real names, schools, numbers and events.',
  },
  {
    key: 'stop',
    icon: 'pause',
    title: 'Stop whenever you like',
    text: 'Tap Decline at any moment. No reason needed, and your base points stay.',
  },
  {
    key: 'help',
    icon: 'buoy',
    title: 'Help is one tap away',
    text: 'Report and Find Support sit on every screen. No one watches these chats live and MindAlly isn’t an emergency service: if something real comes up, mindline 1771 is there 24/7.',
  },
] as const;

type PromiseKey = (typeof PROMISES)[number]['key'];

/**
 * Quick safety check before every practice. Nothing starts ticked: the learner taps each card,
 * and "I agree" only wakes up once all three are ticked. prototype: VIEWS.brief
 */
export function SafetyCheck(props: { ai: boolean; busy: boolean; onAgree: () => void }) {
  const [ticked, setTicked] = useState<ReadonlySet<PromiseKey>>(new Set());
  const toggle = (key: PromiseKey) => {
    navigator.vibrate?.(8); // a tiny tap on phones that support it; ignored elsewhere
    setTicked((old) => {
      const next = new Set(old);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const done = ticked.size === PROMISES.length;
  const left = PROMISES.length - ticked.size;

  return (
    <>
      <div className="h1 safety-h1">Quick safety check</div>
      <p className="safety-intro">Three quick promises before you start. Tap each one to agree.</p>

      <div className="promises">
        {PROMISES.map((promise) => {
          const on = ticked.has(promise.key);
          return (
            <button
              key={promise.key}
              type="button"
              role="checkbox"
              aria-checked={on}
              className={`promise ${on ? 'on' : ''}`}
              onClick={() => toggle(promise.key)}
            >
              <span className="promise-ic">
                <Icon name={promise.icon} />
              </span>
              <span className="promise-txt">
                <b>{promise.title}</b>
                <span>{promise.text}</span>
              </span>
              <span className="promise-box">
                <Icon name="check" />
              </span>
            </button>
          );
        })}
      </div>

      {props.ai && (
        <p className="safety-ai">
          <Icon name="spark" />
          <span>Claude checks each message before it’s delivered and writes the hints. Reports can retain recent delivered messages for review.</span>
        </p>
      )}

      <button className={`btn primary agree ${done ? 'ready' : ''}`} disabled={!done || props.busy} onClick={props.onAgree}>
        {props.busy ? 'Starting…' : done ? 'I agree' : `Tap all 3 to continue · ${left} to go`}
      </button>
    </>
  );
}

/** Friend Mode: type the code a friend shared. */
export function CodeSheet({ onJoin, onClose }: { onJoin: (code: string) => void; onClose: () => void }) {
  const [code, setCode] = useState('');
  const valid = /^[A-HJ-NP-Z2-9]{6}$/.test(code); // same letters the server uses: no I, O, 0 or 1

  return (
    <Sheet label="Enter a room code" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onJoin(code);
        }}
      >
        <label className="label" style={{ marginTop: 0, display: 'block' }} htmlFor="room-code">
          Enter a room code
        </label>
        <input
          id="room-code"
          className="codein"
          value={code}
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABC234"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        <div className="code-err" aria-live="polite">
          {code.length === 6 && !valid ? 'Codes never use I, O, 0 or 1. Check with your friend.' : ''}
        </div>
        <p className="sheet-p small">You’ll get the role your friend didn’t pick, and their round length.</p>
        <div className="row2b">
          <button className="btn primary" disabled={!valid}>
            Join
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Waiting for a random partner, or for a friend to enter the room code. prototype: VIEWS.waiting */
export function Waiting(props: { room: PracticeState; busy: boolean; onCancel: () => void; onCopied: (ok: boolean) => void }) {
  const { room } = props;
  const copy = () =>
    navigator.clipboard
      .writeText(room.code)
      .then(() => props.onCopied(true))
      .catch(() => props.onCopied(false));

  return (
    <>
      <div className="wait">
        {room.mode === 'random' ? (
          <>
            <div className="spinner" role="progressbar" aria-label="Finding a partner" />
            <h3>Finding a partner…</h3>
            <p>
              Random Mode · {room.minutes} min · You’ll be the {roleName(room.role)}
            </p>
          </>
        ) : (
          <>
            <div className="roomcode" aria-label={`Room code ${room.code.split('').join(' ')}`}>
              {room.code}
            </div>
            <h3>Share this room code</h3>
            <p>
              Tell your friend in person or by message.
              <br />
              Waiting for them to join…
            </p>
            <button className="btn small" onClick={copy}>
              Copy code
            </button>
          </>
        )}
      </div>
      <button className="btn" onClick={props.onCancel} disabled={props.busy}>
        {props.busy ? 'Cancelling…' : 'Cancel'}
      </button>
    </>
  );
}
