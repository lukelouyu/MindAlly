/*
 * Pieces shared by the practice screens. Texts and layout follow the prototype simulator used
 * in the submission video (prototype/app.js: SCENARIO, ROLE_TEXT, progress(), timerChip()).
 */
import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  PracticeClientEvents, PracticeResult, PracticeRole, PracticeServerEvents, PracticeState,
} from '../../../../server/src/protocol.ts';
import { Icon } from '../../icons.tsx';

/** Socket.IO client typed with the practice events. */
export type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;

/** Picture for each practice role. */
export const AVATAR: Record<PracticeRole, string> = { listener: '/avatar-listener.png', talker: '/avatar-talker.png' };
/** Display name of a role. */
export const roleName = (role: PracticeRole) => (role === 'listener' ? 'Listener' : 'Talker');
/** The role the learner swaps to. */
export const otherRole = (role: PracticeRole): PracticeRole => (role === 'listener' ? 'talker' : 'listener');

/** Short tip for each role, shown on the scenario and swap screens. */
export const ROLE_TEXT: Record<PracticeRole, string> = {
  listener: 'Check in privately. Ask if now is a good time, listen first, and respect it if they want space.',
  talker: 'Play the groupmate. Share at your own pace, or ask for space. Keep it fictional.',
};

/** Splits the server's scenario into a heading (first sentence) and the rest, like the prototype card. */
export function splitScenario(text: string): { title: string; body: string } {
  const end = text.indexOf('. ');
  return end === -1 ? { title: text, body: '' } : { title: text.slice(0, end + 1), body: text.slice(end + 2) };
}

/** Waits for the server's answer. Turns a timeout or a refusal into an Error with a message to show. */
export async function getReply<T>(request: Promise<PracticeResult<T>>): Promise<T> {
  const result = await request.catch(() => {
    throw new Error('MindAlly took too long to answer. Check your connection and try again.');
  });
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

/** Session progress tracker: Scenario, Round 1, Swap, Round 2, Debrief. prototype: progress(now) */
const STAGES = ['Scenario', 'Round 1', 'Swap', 'Round 2', 'Debrief'];
/** Progress strip: Scenario, Round 1, Swap, Round 2, Debrief. */
export function Progress({ now }: { now: number }) {
  return (
    <div className="prog" aria-label={`Session progress: ${STAGES[now]}`}>
      {STAGES.map((stage, i) => (
        <div key={stage} className={`st ${i < now ? 'done' : i === now ? 'now' : ''}`}>
          <i />
          <span>
            {i < now ? '✓ ' : ''}
            {stage}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Seconds left in the round. The server sends the time left whenever the state changes; between
 * updates we count down locally, so the clock moves smoothly without extra network traffic.
 */
export function useSecondsLeft(timer: PracticeState['timer']): number {
  const [seconds, setSeconds] = useState(() => Math.ceil(timer.remainingMs / 1000));
  useEffect(() => {
    const until = performance.now() + timer.remainingMs;
    const tick = () => setSeconds(Math.max(0, Math.ceil((until - performance.now()) / 1000)));
    tick();
    if (!timer.running) return;
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [timer]);
  return seconds;
}

/** Formats seconds as `mm:ss` for the timer. */
export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** The clock chip in the top bar. Faded while the round is not running. prototype: timerChip(on) */
export function TimerChip({ seconds, running }: { seconds: number; running: boolean }) {
  return (
    <span className={`chip ${running ? '' : 'off'}`} role="timer" aria-label={`Time left ${mmss(seconds)}`}>
      <Icon name="clock" />
      <span>{mmss(seconds)}</span>
    </span>
  );
}
