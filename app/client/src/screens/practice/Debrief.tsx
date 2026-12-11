/*
 * Private debrief after both rounds (deck mock-up "Debrief", prototype styles .stars/.fb/.pts).
 *
 * - "How supported did you feel?" goes to the server: stars x 2 become your partner's rating
 *   bonus. They never see the number or who gave it.
 * - "How did you do?", your feedback and the follow-up stay on this device only, as a private
 *   journal. Nothing in them is sent anywhere.
 */
import { useState } from 'react';
import { Note } from '../../components.tsx';
import { Icon } from '../../icons.tsx';
import { getReply, type PracticeSocket } from './shared.tsx';

const JOURNAL_KEY = 'mindally.journal';
const BASE_POINTS = 60;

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
function saveJournal(entry: { self: number; feedback: string; followUp: 'yes' | 'notyet' | null }) {
  try {
    const old: unknown = JSON.parse(localStorage.getItem(JOURNAL_KEY) ?? '[]');
    const list = Array.isArray(old) ? old : [];
    list.push({ ...entry, at: new Date().toISOString() });
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(list.slice(-20)));
  } catch {
    // Storage blocked (private mode): the journal is simply not kept. The rating still counts.
  }
}

export function Debrief(props: { socket: PracticeSocket | null; partner: string; onDone: (saved: boolean) => void }) {
  const [supported, setSupported] = useState(0);
  const [self, setSelf] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [followUp, setFollowUp] = useState<'yes' | 'notyet' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (!props.socket?.connected) throw new Error('You’re offline, so the rating could not be sent. Try again in a moment.');
      await getReply(props.socket.timeout(7000).emitWithAck('practice:rate', supported));
      saveJournal({ self, feedback: feedback.trim(), followUp });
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

      <div className="label" style={{ marginTop: 0 }}>
        Follow-up
      </div>
      <div className="q" style={{ marginTop: 0 }}>
        Did a suitable opportunity arise?
      </div>
      <div className="choice2" role="radiogroup" aria-label="Did a suitable opportunity arise since your last practice?">
        {(
          [
            ['yes', 'Yes, I checked in'],
            ['notyet', 'Not yet'],
          ] as const
        ).map(([value, text]) => (
          <button
            key={value}
            role="radio"
            aria-checked={followUp === value}
            className={`btn ${followUp === value ? 'on' : ''}`}
            onClick={() => setFollowUp(followUp === value ? null : value)}
          >
            {text}
          </button>
        ))}
      </div>
      <p className="fine-note">Keep it general. Leave out names and details.</p>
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

/** After the debrief. */
export function Thanks({ saved, onAgain, onHome }: { saved: boolean; onAgain: () => void; onHome: () => void }) {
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
