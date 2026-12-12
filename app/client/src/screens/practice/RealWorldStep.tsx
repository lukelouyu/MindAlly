/*
 * "One real-world step" (pitch slide 10, prototype/app.js VIEWS.action): after the debrief the
 * learner may pick one small, voluntary thing to try this week, or "Not this week".
 *
 * Only the step's fixed id is sent to the server, saved against the anonymous alias. No free text,
 * no names. Seven days later Home asks how it went (CheckInCard in screens/Home.tsx).
 * A learner has one open step at a time: if they already have one, this screen is skipped.
 */
import { useEffect, useRef, useState } from 'react';
import type { PendingStep, RealWorldAction } from '../../../../server/src/protocol.ts';
import { chooseStep, loadStep } from '../../api.ts';
import { Note } from '../../components.tsx';

/** What each stored step id means, in the prototype's words. Also shown on Home's check-in. */
export const STEP_TEXT: Record<RealWorldAction, string> = {
  check_in: 'Check in privately with someone who seems off, if the moment feels right',
  invite: 'Invite a quieter friend to the next meal or meeting, and let them say no',
  share_support: 'Share a Find Support option with someone who asks for it',
};
const CHOICES = Object.keys(STEP_TEXT) as RealWorldAction[];

/** What the learner ended up with, for the Thanks screen. */
export type StepResult =
  | { kind: 'chosen'; step: PendingStep } // picked one now
  | { kind: 'open'; step: PendingStep } // already had one, so nothing was asked
  | { kind: 'none' }; // "Not this week": nothing is sent or stored

/** Lets the learner pick one voluntary real-world step after the debrief, or none. */
export function RealWorldStep({ onDone }: { onDone: (result: StepResult) => void }) {
  const [checking, setChecking] = useState(true);
  const [pick, setPick] = useState<RealWorldAction | 'none' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // An open step from an earlier practice: don't ask again, so its check-in isn't pushed back.
  useEffect(() => {
    let current = true;
    loadStep()
      .then((step) => {
        if (!current) return;
        if (step) doneRef.current({ kind: 'open', step });
        else setChecking(false);
      })
      .catch(() => current && setChecking(false)); // can't tell: show the choices; saving reports any problem
    return () => {
      current = false;
    };
  }, []);

  async function save() {
    if (!pick || saving) return;
    if (pick === 'none') {
      onDone({ kind: 'none' }); // nothing is sent or stored
      return;
    }
    setSaving(true);
    setError('');
    try {
      onDone({ kind: 'chosen', step: await chooseStep(pick) });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  if (checking) {
    return (
      <p className="loading" role="status">
        One moment…
      </p>
    );
  }

  return (
    <>
      <div className="h1">Try one thing this week?</div>
      <p className="lead">Only if a suitable moment comes up. It’s your choice, and you can skip.</p>
      <div role="radiogroup" aria-label="One real-world step to try this week">
        {[...CHOICES, 'none' as const].map((id) => (
          <button key={id} role="radio" aria-checked={pick === id} className={`pick ${pick === id ? 'on' : ''}`} onClick={() => setPick(id)}>
            <span className="radio" />
            {id === 'none' ? 'Not this week' : STEP_TEXT[id]}
          </button>
        ))}
      </div>
      <div style={{ height: 6 }} />
      <Note>Saved with your anonymous alias, never names or details. Home asks how it went in a week.</Note>
      <div className="code-err" role="alert">
        {error}
      </div>
      <button className="btn primary" onClick={save} disabled={!pick || saving} style={{ marginTop: 4 }}>
        {saving ? 'Saving…' : 'Save my step'}
      </button>
    </>
  );
}
