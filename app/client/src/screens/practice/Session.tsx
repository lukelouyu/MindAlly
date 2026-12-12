/*
 * The practice itself: scenario, chat rounds, swap, pause and end.
 * prototype/app.js: VIEWS.scenario, VIEWS.chat, VIEWS.swap, VIEWS.ended and the crisis sheet.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { PracticeEnd, PracticeHint, PracticeState } from '../../../../server/src/protocol.ts';
import { Note } from '../../components.tsx';
import { Icon } from '../../icons.tsx';
import { AVATAR, getReply, Progress, ROLE_TEXT, roleName, splitScenario, type PracticeSocket } from './shared.tsx';

function ReadyButton({ room, label, onReady }: { room: PracticeState; label: string; onReady: () => void }) {
  return (
    <>
      <button className={`btn primary ${room.ready ? 'waiting' : ''}`} onClick={onReady} disabled={room.ready}>
        {room.ready ? 'Ready ✓' : label}
      </button>
      <div className="ready-state" role="status">
        {room.ready ? `Waiting for ${room.partner ?? 'your partner'} to tap Ready…` : ''}
      </div>
    </>
  );
}

/** Shows the shared scenario and the learner's role, with the Ready button. */
export function Scenario({ room, onReady }: { room: PracticeState; onReady: () => void }) {
  const scenario = room.scenarioTitle ? { title: room.scenarioTitle, body: room.scenario } : splitScenario(room.scenario);
  return (
    <>
      <Progress now={0} />
      <div className="h1">Before you start</div>
      <p className="paired">
        You’re paired with <b>{room.partner}</b>.
      </p>
      <div className="card">
        <div className="tag">Fictional scenario</div>
        <h3>{scenario.title}</h3>
        {scenario.body && <p>{scenario.body}</p>}
      </div>
      <div className="label">Your role · Round 1 of 2</div>
      <div className="myrole">
        <img src={AVATAR[room.role]} alt="" />
        <div>
          <small>YOU ARE THE</small>
          <b>{roleName(room.role)}</b>
          <p>{room.scenarioRoleTip ?? ROLE_TEXT[room.role]}</p>
        </div>
      </div>
      <Note>Chat and timer unlock after both learners tap Ready.</Note>
      <div className="grow" />
      <ReadyButton room={room} label="Ready" onReady={onReady} />
    </>
  );
}

/** Between rounds: shows the learner's new role, with the Ready button. */
export function Swap({ room, onReady }: { room: PracticeState; onReady: () => void }) {
  return (
    <>
      <Progress now={2} />
      <div className="swap">
        <div className="swapvis">
          <img src={AVATAR.listener} alt="" />
          <Icon name="swap" />
          <img src={AVATAR.talker} alt="" />
        </div>
        <h3>Swap roles</h3>
        <p>
          You’re now the <b>{roleName(room.role)}</b>.
          <br />
          {room.scenarioRoleTip ?? "Same scenario, new perspective."}
        </p>
      </div>
      <ReadyButton room={room} label="Ready for round 2" onReady={onReady} />
    </>
  );
}

/** Each learner can end the exercise. Resuming requires agreement from both. */
export function Paused({ room, onReady, onSupport, onEnd }: {
  room: PracticeState; onReady: () => void; onSupport: () => void; onEnd: () => void;
}) {
  return (
    <>
      <div className="wait crisis" role="status">
        <h3>Practice paused</h3>
        {room.privateSupport ? (
          <p>Support is available. Your message was held, and you can take a break, contact someone you trust, or find support beyond practice.</p>
        ) : (
          <p>The timer is paused for safety. You can end the exercise or continue if both learners agree.</p>
        )}
        <p>You keep any base points already earned.</p>
      </div>
      {room.privateSupport && <button className="btn primary" onClick={onSupport}>Get support</button>}
      <button className="btn" onClick={onEnd}>End practice</button>
      <ReadyButton room={room} label={room.privateSupport ? 'It was fictional · request to continue' : 'Agree to continue'} onReady={onReady} />
    </>
  );
}

const END_TEXT: Record<PracticeEnd, string> = {
  completed: 'Both rounds are done.',
  declined: 'Someone tapped Decline. No reason needed. Base points are kept once a practice has started.',
  disconnected: 'The connection was lost, so the practice ended. Base points are kept once a practice has started.',
  expired: 'The room closed after 15 minutes without the next step.',
  conduct: 'A harmful message was held. Live practice is paused for one hour and a review record was created. Any base points earned are kept.',
  safety: 'The practice ended because of a safety concern. Support is here if you need it.',
  partner_safety: 'The practice ended for safety reasons. Nothing you did caused this.',
  error: 'Something went wrong on our side while saving the round, so the practice ended. Rounds already saved are kept.',
};

/** Shown when a practice ends early; explains why and offers next steps. */
export function Ended(props: { reason: PracticeEnd; onAgain: () => void; onHome: () => void; onSupport: () => void }) {
  const { reason, onAgain, onHome, onSupport } = props;
  return (
    <>
      <div className="wait">
        <h3>The practice has ended</h3>
        <p>{END_TEXT[reason]}</p>
        <p className="small">If something real came up, national mindline 1771 is there 24/7.</p>
      </div>
      {/* Only the sender of a message that ended the practice sees this; the partner gets the neutral text. */}
      {reason === 'safety' && (
        <button className="btn primary" style={{ marginBottom: 10 }} onClick={onSupport}>
          Find Support
        </button>
      )}
      <div className="row2b">
        <button className="btn primary" onClick={onAgain}>
          Practise again
        </button>
        <button className="btn" onClick={onHome}>
          Home
        </button>
      </div>
    </>
  );
}

/** One chat round. prototype: VIEWS.chat (progress, title with role pill, time bar, messages, hint, composer). */
export function Chat(props: {
  room: PracticeState;
  socket: PracticeSocket;
  secondsLeft: number;
  ai: boolean;
  onSupport: () => void; // opens the Find Support sheet over the chat
}) {
  const { room, socket, secondsLeft, ai, onSupport } = props;
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [hint, setHint] = useState<PracticeHint | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [held, setHeld] = useState(''); // why the last message was held back, if it was
  const list = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const lastId = room.messages.at(-1)?.id;
  const partner = room.partner ?? 'Your partner';
  const elapsed = room.timer.totalMs > 0 ? 1 - (secondsLeft * 1000) / room.timer.totalMs : 0;

  // Keep the newest message in view.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lastId]);

  // A hint answers the partner's latest message, so drop it once they send a new one.
  // The ref lets a hint that was still loading notice the change too (see askHint).
  const partnerLastId = room.messages.filter((m) => m.role !== room.role).at(-1)?.id;
  const partnerLastRef = useRef(partnerLastId);
  useEffect(() => {
    partnerLastRef.current = partnerLastId;
    setHint(null);
  }, [partnerLastId]);

  async function send() {
    const text = draft.trim();
    if (sending || !text || room.warning) return;
    setSending(true);
    setHeld('');
    try {
      const result = await getReply<{ cue?: string }>(socket.timeout(7000).emitWithAck('practice:send', text));
      if (result.cue) {
        setHeld(result.cue); // a gentle nudge: the message was not sent, the learner can rephrase
      } else {
        setDraft('');
        setHint(null);
      }
    } catch (err) {
      setHeld((err as Error).message);
    } finally {
      setSending(false);
      composer.current?.focus();
    }
  }

  async function askHint() {
    if (hintLoading) return;
    setHintLoading(true);
    setHeld('');
    const askedAbout = partnerLastRef.current;
    try {
      const next = await getReply<PracticeHint>(socket.timeout(9000).emitWithAck('practice:hint'));
      // Skip a hint written for a message the partner has since followed up.
      if (partnerLastRef.current === askedAbout) setHint(next);
    } catch (err) {
      setHeld((err as Error).message);
    } finally {
      setHintLoading(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter adds a new line (phone keyboards use the send button).
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <>
      <Progress now={room.round === 1 ? 1 : 3} />
      <div className="h1 chat-h1">
        Your conversation <span className="rolepill">You: {roleName(room.role)}</span>
      </div>
      <div className="tbar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, Math.max(0, elapsed * 100))}%` }} />
      </div>

      <div className="msgs chat-msgs" ref={list} role="log" aria-label="Conversation" aria-live="polite">
        {room.messages.length === 0 && (
          <p className="chat-empty">
            {room.role === 'listener'
              ? 'You start. Open gently and ask if now is a good time to talk.'
              : `${partner} starts as the Listener. Reply in character when they check in.`}
          </p>
        )}
        {room.messages.map((m) => {
          const mine = m.role === room.role;
          return (
            <div key={m.id} className={`msg ${mine ? 'me' : ''}`}>
              <div className="who">{mine ? 'YOU' : partner}</div>
              <div className="txt">{m.text}</div>
            </div>
          );
        })}
      </div>

      {held && (
        <div className="filter" role="alert">
          <div className="row">
            <span className="tag">
              <Icon name="shield" /> Message held
            </span>
            <button className="filter-x" onClick={() => setHeld('')} aria-label="Dismiss">
              ×
            </button>
          </div>
          <p>{held}</p>
          <small>Your message was not sent. You can edit it and try again.</small>
        </div>
      )}

      {room.warning ? (
        <div className="filter" role="alert">
          <p>Your last message was held because it didn’t follow the practice rules.</p>
          <small>Keep it fictional, respect your partner’s pace, and keep personal details private.</small>
          <button
            className="btn small"
            style={{ marginTop: 8 }}
            onClick={() => {
              void getReply(socket.timeout(7000).emitWithAck('practice:acknowledge')).catch((err: Error) => setHeld(err.message));
            }}
          >
            I understand, continue
          </button>
        </div>
      ) : (
        <div className="hint">
          <div className="row">
            <span className="tag">
              <Icon name="spark" /> {ai ? 'AI HINT' : 'HINT'}
            </span>
            {hint ? (
              <button
                className="use"
                onClick={() => {
                  setDraft(hint.suggestion);
                  setHint(null);
                  composer.current?.focus();
                }}
              >
                Use hint
              </button>
            ) : (
              <button className="use" onClick={askHint} disabled={hintLoading}>
                {hintLoading ? 'Thinking…' : 'Get a hint'}
              </button>
            )}
          </div>
          <p className={hint ? undefined : 'hint-idle'}>
            {hint
              ? `${hint.coaching.replace(/[.:]?\s*$/, ':')} “${hint.suggestion}”`
              : `Stuck? Get a suggested line for the ${roleName(room.role)}.`}
          </p>
          {/* They asked about support: options from the Find Support directory, chosen by the server. */}
          {hint?.support && hint.support.length > 0 && (
            <div className="hint-support">
              <div className="hint-support-label">From Find Support</div>
              <ul>
                {hint.support.map((entry) => (
                  <li key={entry.name}>
                    <b>{entry.name}</b> · {entry.detail}
                  </li>
                ))}
              </ul>
              <button type="button" className="hint-support-open" onClick={onSupport}>
                Open Find Support
              </button>
            </div>
          )}
        </div>
      )}

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={composer}
          aria-label="Your message"
          placeholder={room.role === 'listener' ? 'Write a supportive reply…' : 'Share how your character feels…'}
          value={draft}
          maxLength={500}
          disabled={room.warning}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
        />
        <button className={`send ${draft.trim() && !sending ? 'ready' : ''}`} disabled={!draft.trim() || sending || room.warning} aria-label="Send">
          <Icon name="up" />
        </button>
      </form>
    </>
  );
}
