/*
 * Home's optional 1-week check-in on the real-world step chosen after practice (pitch slide 10,
 * prototype/app.js followCard). It appears only once the server says the step is due: 7 days after
 * it was chosen, by the server's clock. Every answer is a fixed choice; "Skip" closes the step
 * without saying what happened. No names, no details, no free text.
 */
import { useEffect, useState } from 'react';
import type { CheckInOutcome, PendingStep } from '../../../server/src/protocol.ts';
import { answerCheckIn, loadStep } from '../api.ts';
import { STEP_TEXT } from './practice/RealWorldStep.tsx';

const ANSWERS: [CheckInOutcome, string][] = [
  ['did_it', 'Yes, I did it'],
  ['tried', 'I tried, but it was hard'],
  ['no_chance', 'No opportunity came up'],
  ['skipped', 'Skip'],
];

const REPLIES: Record<CheckInOutcome, string> = {
  did_it: 'Thanks for trying it. Small steps like this are how support starts.',
  tried: 'Trying counts. Hard moments are worth practising: try a similar one in your next session.',
  no_chance: 'That’s okay. Opportunities come when they come. Practise again any time.',
  skipped: 'Skipped. You can pick a new step after your next practice.',
};

/** `reloadKey` changes on pull-to-refresh, which asks the server again. */
export function CheckInCard({ reloadKey }: { reloadKey: number }) {
  const [step, setStep] = useState<PendingStep | null>(null);
  const [answered, setAnswered] = useState<CheckInOutcome | null>(null);
  const [closed, setClosed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    loadStep()
      .then((s) => current && setStep(s))
      .catch(() => {}); // the check-in is optional: if it can't load, Home simply doesn't show it
    return () => {
      current = false;
    };
  }, [reloadKey]);

  if (closed || (!answered && !step?.due)) return null;

  async function answer(outcome: CheckInOutcome) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await answerCheckIn(outcome);
      setAnswered(outcome);
      setStep(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="follow" aria-label="One-week check-in">
      <div className="ftag">1-week check-in · optional</div>
      {answered ? (
        <>
          <b role="status">{REPLIES[answered]}</b>
          <div className="fbtns">
            <button onClick={() => setClosed(true)}>Close</button>
          </div>
        </>
      ) : (
        <>
          <b>Did an opportunity come up? What happened?</b>
          <small>Your step: “{STEP_TEXT[step!.action]}”</small>
          <div className="fbtns wrap">
            {ANSWERS.map(([outcome, text]) => (
              <button key={outcome} onClick={() => answer(outcome)} disabled={saving}>
                {text}
              </button>
            ))}
          </div>
          {error && (
            <div className="code-err" role="alert">
              {error}
            </div>
          )}
          <div className="fine">Only your choice is saved, with your anonymous alias. No names or details.</div>
        </>
      )}
    </section>
  );
}
