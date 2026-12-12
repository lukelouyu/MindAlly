/*
 * Practice: the live two-person role-play, laid out like the prototype simulator in the
 * submission video (prototype/app.js). The server decides every step (see server/src/practice.ts);
 * this screen sends the learner's choices and shows whatever state the server sends back.
 *
 *   Pairing -> Quick safety check -> Waiting -> Scenario -> Round 1 -> Swap -> Round 2 -> Debrief
 *   -> One real-world step (optional) -> Thanks
 *
 * Decline, Report and Find Support stay at the bottom of every step, as in the prototype.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import type { LearningStatus, PracticeState, SessionAllowance } from '../../../server/src/protocol.ts';
import { Icon } from '../icons.tsx';
import type { MeState } from '../App.tsx';
import { loadLearning, readToken } from '../api.ts';
import { BottomLinks, Toast, TopBar, type ToastMessage } from '../components.tsx';
import { navigate } from '../router.ts';
import { Debrief, Thanks } from './practice/Debrief.tsx';
import { RealWorldStep, type StepResult } from './practice/RealWorldStep.tsx';
import { CodeSheet, Pairing, SafetyCheck, Waiting, type Choices } from './practice/Pairing.tsx';
import { Chat, Ended, Paused, Scenario, Swap } from './practice/Session.tsx';
import { ReportSheet, SupportSheet } from './practice/sheets.tsx';
import { getReply, TimerChip, useSecondsLeft, type PracticeSocket } from './practice/shared.tsx';

/**
 * The practice flow: learning gate, pairing, live session, debrief and real-world step.
 *
 * @param onRoundSaved Reloads the learner's numbers after a round is saved.
 */
export function Practice({ meState, onRoundSaved }: { meState: MeState; onRoundSaved: () => Promise<void> }) {
  const token = meState.status === 'ready' ? readToken() : null;
  const sessions = meState.status === 'ready' ? meState.me.sessions : undefined;
  if (token) return <PracticeEntry key={token} token={token} sessions={sessions} onRoundSaved={onRoundSaved} />;
  return (
    <div className="screen">
      <div className="view">
        <TopBar title="Pairing" onBack={() => navigate('home')} />
        <div className="body">
          {meState.status === 'error' ? (
            <div className="err" role="alert">
              <span>{meState.message}</span>
              <button onClick={() => window.location.reload()}>Try again</button>
            </div>
          ) : (
            <p className="loading" role="status">
              Getting ready…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function PracticeEntry(props: Parameters<typeof PracticeRoom>[0]) {
  const [status, setStatus] = useState<LearningStatus | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    loadLearning()
      .then((s) => current && setStatus(s))
      .catch((e: Error) => current && setError(e.message));
    return () => {
      current = false;
    };
  }, []);
  const allowed = status && (!status.pilotRequired || status.passed);
  if (allowed) return <PracticeRoom {...props} />;
  return <PracticeGate status={status} error={error} />;
}

/*
 * Shown until a learner may join live practice: two steps (lessons, then the assessment),
 * each marked done, current or still to come, and one button for whatever comes next.
 * Find Support stays reachable at the bottom, styled as a row rather than a bare link.
 */
function PracticeGate({ status, error }: { status: LearningStatus | null; error: string }) {
  const total = status?.lessons.length ?? 0;
  const done = status?.completed.length ?? 0;
  const lessonsDone = total > 0 && done >= total;
  const passed = !!status?.passed;
  // Which step is current: 0 lessons, 1 assessment, 2 both done.
  const current = !lessonsDone ? 0 : !passed ? 1 : 2;
  const steps = [
    {
      title: 'Lessons',
      detail: total ? `${done} of ${total} done` : 'Short lessons with examples',
      progress: total ? done / total : 0,
    },
    {
      title: 'Assessment',
      detail: passed ? `Passed${status?.score != null ? ` · ${status.score}%` : ''}` : 'A short check of what you learned',
    },
  ];
  const cta = ['Continue lessons', 'Take the assessment', null][current];
  const ctaLabel = current === 0 && done === 0 ? 'Start learning' : cta;

  return (
    <div className="screen">
      <div className="view">
        <TopBar title="Live practice" onBack={() => navigate('home')} />
        <main className="body gate">
          <section className="gate-hero">
            <span className="gate-badge" aria-hidden="true">
              <Icon name="lock" />
            </span>
            <h2>Get ready to practise</h2>
            <p>{status ? 'Two steps before you join a live round with another learner.' : error || 'Checking your progress…'}</p>
          </section>

          <ol className={`gate-steps${status ? '' : ' is-loading'}`} aria-busy={!status}>
            {steps.map((step, i) => {
              const state = !status ? 'todo' : i < current ? 'done' : i === current ? 'now' : 'todo';
              return (
                <li key={step.title} className={`gate-step ${state}`} style={{ animationDelay: `${i * 80}ms` }}>
                  <span className="gate-dot" aria-hidden="true">
                    {state === 'done' ? <Icon name="check" /> : i + 1}
                  </span>
                  <div className="gate-text">
                    <b>{step.title}</b>
                    <small>{step.detail}</small>
                    {i === 0 && state === 'now' && total > 0 && (
                      <span className="gate-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                        <span style={{ width: `${(step.progress ?? 0) * 100}%` }} />
                      </span>
                    )}
                  </div>
                  <span className="gate-state">{state === 'done' ? 'Done' : state === 'now' ? 'Next' : ''}</span>
                </li>
              );
            })}
          </ol>

          {ctaLabel ? (
            <button className="btn primary gate-cta" onClick={() => navigate('learn')} disabled={!status}>
              {ctaLabel} <Icon name="next" />
            </button>
          ) : (
            <div className="gate-wait" role="status">
              <Icon name="check" /> You're all set. Opening live practice…
            </div>
          )}

          <button className="navrow gate-help" onClick={() => navigate('support')}>
            <span className="ic">
              <Icon name="buoy" />
            </span>
            Need to talk to someone now?<span className="chev">›</span>
          </button>
        </main>
      </div>
    </div>
  );
}

type Pending = { kind: 'start' } | { kind: 'join'; code: string }; // waiting for the safety check
type OpenSheet = null | 'report' | 'support' | 'code';
const IDLE_TIMER: PracticeState['timer'] = { remainingMs: 0, totalMs: 0, running: false };

function PracticeRoom({ token, sessions, onRoundSaved }: { token: string; sessions?: SessionAllowance; onRoundSaved: () => Promise<void> }) {
  const socketRef = useRef<PracticeSocket | null>(null);
  const savedRef = useRef(onRoundSaved);
  savedRef.current = onRoundSaved;
  const phaseRef = useRef<PracticeState['phase'] | null>(null); // the phase before the latest update
  const [ai, setAi] = useState<boolean | null>(null); // null until connected
  const [room, setRoom] = useState<PracticeState | null>(null);
  const [choices, setChoices] = useState<Choices>({ mode: 'random', role: 'listener', minutes: 5 });
  const [pending, setPending] = useState<Pending | null>(null);
  // After the debrief: `step` is null while the real-world step screen is open, then what was chosen.
  const [after, setAfter] = useState<null | { saved: boolean; step: StepResult | null }>(null);
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const secondsLeft = useSecondsLeft(room?.timer ?? IDLE_TIMER);

  const say = (text: string, kind: ToastMessage['kind'] = 'ok') => setToast({ id: Date.now(), text, kind });

  // One connection for as long as this screen is open. Leaving the screen closes it, which the
  // server treats like Decline for any practice in progress.
  useEffect(() => {
    const socket: PracticeSocket = io({ auth: { token } });
    socketRef.current = socket;
    socket.on('practice:settings', (settings) => {
      setAi(settings.ai);
      setError('');
    });
    socket.on('practice:state', (state) => {
      // The server sends 'swap' (round 1 done) and 'ended' + 'completed' (round 2 done) only after
      // saving the round, so re-fetch /api/me then: Home shows the new rounds count straight away.
      const before = phaseRef.current;
      phaseRef.current = state.phase;
      // Also when a session starts (preview to chat): its base points and session count change then.
      const roundSaved =
        (state.phase === 'chat' && before === 'preview') ||
        (state.phase === 'swap' && before === 'chat') ||
        (state.phase === 'ended' && state.endReason === 'completed' && before !== 'ended');
      if (roundSaved) savedRef.current().catch(() => {}); // a failed refresh just leaves the old count
      // Our own message ended the practice for apparent serious risk: open Find Support right away.
      if (state.phase === 'ended' && state.endReason === 'safety' && before !== 'ended') setSheet('support');
      setRoom(state);
      setPending(null);
    });
    socket.on('connect_error', (err) => setError(err.message || 'Can’t reach MindAlly right now.'));
    socket.on('disconnect', () => {
      setAi(null);
      setRoom((current) =>
        current && current.phase !== 'ended'
          ? { ...current, phase: 'ended', endReason: 'disconnected', messages: [], warning: false }
          : current,
      );
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  /** Sends one request and shows any refusal as an error. Returns true when it worked. */
  async function request(send: (socket: PracticeSocket) => Promise<unknown>): Promise<boolean> {
    const socket = socketRef.current;
    if (!socket?.connected) {
      setError('Practice is reconnecting. Try again in a moment.');
      return false;
    }
    setBusy(true);
    setError('');
    try {
      await send(socket);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const agree = () => {
    if (!pending) return;
    const setup = { ...choices, agreed: true };
    void request((s) =>
      getReply(
        pending.kind === 'join'
          ? s.timeout(7000).emitWithAck('practice:join', pending.code, true)
          : s.timeout(7000).emitWithAck(choices.mode === 'random' ? 'practice:find' : 'practice:create', setup),
      ),
    );
  };
  const ready = () => void request((s) => getReply(s.timeout(7000).emitWithAck('practice:ready')));
  const cancel = () =>
    void request((s) => getReply(s.timeout(7000).emitWithAck('practice:cancel'))).then((done) => done && setRoom(null));
  const startOver = () => {
    setRoom(null);
    setPending(null);
    setAfter(null);
    setError('');
  };

  const phase = room?.phase;
  const active = Boolean(room && phase !== 'ended' && phase !== 'waiting'); // paired and practising
  const debriefing = phase === 'ended' && room?.endReason === 'completed' && !after;
  const choosingStep = Boolean(after && !after.step);
  const stepDone = useCallback((step: StepResult) => setAfter((a) => a && { ...a, step }), []);

  function back() {
    if (active) say('Use Decline to leave. It ends the practice, and you keep your base points.');
    else if (phase === 'waiting') cancel();
    else if (debriefing) say('Tap Skip to leave the debrief.');
    else if (choosingStep) stepDone({ kind: 'none' }); // back = "Not this week": nothing is saved
    else if (pending && !room) setPending(null);
    else navigate('home');
  }

  // Top bar title and timer, as in the prototype: "Pairing", "Practice", "Round 1 of 2", "Debrief".
  let title = 'Pairing';
  if (pending && !room) title = 'Before you start';
  if (phase === 'preview') title = 'Practice';
  if (phase === 'chat' || phase === 'paused' || phase === 'swap') title = `Round ${room!.round} of 2`;
  if (phase === 'ended') title = debriefing ? 'Debrief' : choosingStep ? 'One real-world step' : after ? 'Well done' : 'Practice ended';
  const showTimer = phase === 'preview' || phase === 'chat' || phase === 'swap' || phase === 'paused';

  let content;
  if (after?.step) {
    content = <Thanks saved={after.saved} step={after.step} onAgain={startOver} onHome={() => navigate('home')} />;
  } else if (after) {
    content = <RealWorldStep onDone={stepDone} />;
  } else if (room && debriefing) {
    content = <Debrief socket={socketRef.current} partner={room.partner ?? 'your partner'} onDone={(saved) => setAfter({ saved, step: null })} />;
  } else if (room?.phase === 'ended') {
    content = <Ended reason={room.endReason ?? 'disconnected'} onAgain={startOver} onHome={() => navigate('home')} onSupport={() => setSheet('support')} />;
  } else if (room?.phase === 'waiting') {
    content = <Waiting room={room} busy={busy} onCancel={cancel} onCopied={(ok) => say(ok ? 'Code copied.' : 'Could not copy. Read the code out instead.', ok ? 'ok' : 'error')} />;
  } else if (room?.phase === 'preview') {
    content = <Scenario room={room} onReady={ready} />;
  } else if (room?.phase === 'chat' && socketRef.current) {
    content = <Chat key={`${room.code}:${room.round}`} room={room} socket={socketRef.current} secondsLeft={secondsLeft} ai={Boolean(ai)} onSupport={() => setSheet('support')} />;
  } else if (room?.phase === 'swap') {
    content = <Swap room={room} onReady={ready} />;
  } else if (room?.phase === 'paused') {
    content = <Paused room={room} onReady={ready} onSupport={() => setSheet('support')}
      onEnd={() => socketRef.current?.emit('practice:decline')} />;
  } else if (pending) {
    content = <SafetyCheck ai={Boolean(ai)} busy={busy} onAgree={agree} />;
  } else {
    content = (
      <Pairing
        choices={choices}
        onChange={setChoices}
        connecting={ai === null}
        sessions={sessions}
        onStart={() => setPending({ kind: 'start' })}
        onEnterCode={() => setSheet('code')}
      />
    );
  }

  return (
    <div className="screen practice">
      <div className="view">
        <TopBar title={title} onBack={back} right={showTimer && <TimerChip seconds={secondsLeft} running={phase === 'chat'} />} />
        <div className={`body ${phase === 'chat' ? 'chat-body' : 'practice-body'}`}>
          {error && (
            <div className="err" role="alert">
              <span>{error}</span>
              <button onClick={() => setError('')}>OK</button>
            </div>
          )}
          {content}
        </div>
        <BottomLinks
          onDecline={active ? () => socketRef.current?.emit('practice:decline') : undefined}
          onReport={() => setSheet('report')}
          onSupport={() => setSheet('support')}
        />
      </div>

      {sheet === 'report' && <ReportSheet socket={socketRef.current} canBlock={Boolean(room?.partner)} onClose={() => setSheet(null)} />}
      {sheet === 'support' && <SupportSheet onClose={() => setSheet(null)} />}
      {sheet === 'code' && (
        <CodeSheet
          onClose={() => setSheet(null)}
          onJoin={(code) => {
            setSheet(null);
            setPending({ kind: 'join', code });
          }}
        />
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}
