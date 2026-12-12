/*
 * Private debrief after both rounds (deck mock-up "Debrief", prototype styles .stars/.fb/.pts).
 *
 * - "How supported did you feel?" goes to the server: stars x 2 become your partner's rating
 *   bonus. They never see the number or who gave it.
 * - "How did you do?" and your feedback stay on this device only, as a private journal.
 *   Nothing in them is sent anywhere.
 *
 * The real-world step and its 1-week follow-up come next, on their own screen (RealWorldStep.tsx).
 */
import { useState } from 'react';
import { Note } from '../../components.tsx';
import { BASE_POINTS } from '../../../../server/src/protocol.ts';
import { Icon } from '../../icons.tsx';
import { STEP_TEXT, type StepResult } from './RealWorldStep.tsx';
import { getReply, type PracticeSocket } from './shared.tsx';

const JOURNAL_KEY = 'mindally.journal';

function Stars({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n === 1 ? '' : 's'}`}
          className={`star ${n <= value ? 'on' : ''}`}
          // Tapping the current rating again clears it, so 0 is always possible.
          onClick={() => onChange(value === n ? 0 : n)}
        >
          <Icon name="star" />
        </button>
      ))}
      <span className="n">{value} / 5</span>
    </div>
  );
}

/** Saves the private part of the debrief on this device (last 20 entries). */
function saveJournal(entry: { self: number; feedback: string }) {
  try {
    const old: unknown = JSON.parse(localStorage.getItem(JOURNAL_KEY) ?? '[]');
    const list = Array.isArray(old) ? old : [];
    list.push({ ...entry, at: new Date().toISOString() });
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(list.slice(-20)));
  } catch {
    // Storage blocked (private mode): the journal is simply not kept. The rating still counts.
  }
}

/**
 * Private debrief after Round 2.
 *
 * @param onDone Called with whether the partner rating was saved.
 */
export function Debrief(props: { socket: PracticeSocket | null; partner: string; onDone: (saved: boolean) => void }) {
  const [supported, setSupported] = useState(0);
  const [self, setSelf] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (!props.socket?.connected) throw new Error('You’re offline, so the rating could not be sent. Try again in a moment.');
      await getReply(props.socket.timeout(7000).emitWithAck('practice:rate', supported));
      saveJournal({ self, feedback: feedback.trim() });
      props.onDone(true);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <>
      <Note>Your partner never sees these ratings, your notes or your points.</Note>

      <div className="q">How supported did you feel?</div>
      <Stars label={`How supported ${props.partner} made you feel`} value={supported} onChange={setSupported} />

      <div className="q">How did you do?</div>
      <Stars label="How you think you did" value={self} onChange={setSelf} />

      <label className="label" htmlFor="debrief-feedback" style={{ display: 'block', marginTop: 18 }}>
        Feedback
      </label>
      <textarea
        id="debrief-feedback"
        className="fb"
        placeholder="What would you do differently next time?"
        maxLength={600}
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
      />
      <hr />

      <div className="pts">
        <div>
          <small>Base points</small>
          <b>{BASE_POINTS}</b>
        </div>
        <div>
          <small>Rating bonus</small>
          <b>+0–10</b>
        </div>
        <div className="fine">From your partner’s rating. Ratings never deduct points.</div>
      </div>

      <div className="code-err" role="alert">
        {error}
      </div>
      <div className="row2" style={{ marginTop: 4 }}>
        <button className="btn primary" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save debrief'}
        </button>
        <button className="btn" onClick={() => props.onDone(false)} disabled={saving}>
          Skip
        </button>
      </div>
    </>
  );
}

/** The day Home starts asking about the step, e.g. "Friday, 18 Dec". */
function whenDue(dueAt: string): string {
  return new Date(dueAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}

/** After the debrief and the real-world step. */
export function Thanks(props: { saved: boolean; step: StepResult; onAgain: () => void; onHome: () => void }) {
  const { saved, step, onAgain, onHome } = props;
  return (
    <>
      <div className="wait">
        <div className="pair">
          <img src="/avatar-listener.png" alt="" />
          <span className="link" />
          <img src="/avatar-talker.png" alt="" />
        </div>
        <h3>Thanks for practising</h3>
        <p>
          +{BASE_POINTS} base points are on Home.
          <br />
          {saved ? 'Your debrief is saved.' : 'Debrief skipped. Nothing was saved.'} Any rating bonus from your partner
          appears there too.
        </p>
        {step.kind !== 'none' && (
          <p className="thanks-step">
            {step.kind === 'open' ? 'You already have a step this week: ' : 'Your step: '}“{STEP_TEXT[step.step.action]}”.
            <br />
            {step.step.due ? 'Home asks how it went.' : `Home asks how it went from ${whenDue(step.step.dueAt)}.`}
          </p>
        )}
      </div>
      <div className="row2b">
        <button className="btn primary" onClick={onHome}>
          Back to Home
        </button>
        <button className="btn" onClick={onAgain}>
          Practise again
        </button>
      </div>
    </>
  );
}
