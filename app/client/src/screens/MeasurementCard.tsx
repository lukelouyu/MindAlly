import { useEffect, useState } from 'react';
import type { PracticeMeasurement } from '../../../server/src/protocol.ts';
import { loadMeasurement, saveMeasurement } from '../api.ts';

/** Optional before- and after-practice self-check card on the Learning screen. */
export function MeasurementCard() {
  const [data, setData] = useState<PracticeMeasurement | null>(null);
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    loadMeasurement().then((value) => { if (active) setData(value); })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function submit() {
    if (!data?.phase || busy) return;
    setBusy(true);
    setError('');
    try {
      setData(await saveMeasurement(data.phase, answers));
      setOpen(false);
      setAnswers([]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = data?.phase === 'before' ? 'Before-practice check' : 'After-practice check';
  return (
    <section className="learning-card" aria-labelledby="practice-measurement-title">
      <h2 id="practice-measurement-title">Optional practice checks</h2>
      <p>These draft questions help you reflect on your listening skills.</p>
      {data?.before != null && <p>Before practice · {data.before}/6</p>}
      {data?.after != null && <p>After practice · {data.after}/6</p>}
      {data && data.before !== null && data.after === null && !data.phase && <p>Complete a live round to open the after-practice check.</p>}
      {data?.phase && (
        open ? (
          <form className="learning" aria-label={label} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
            <h3>{label}</h3>
            {data.questions.map(({ prompt, choices }, index) => (
              <fieldset key={prompt} disabled={busy}>
                <legend>{prompt}</legend>
                {choices.map((choice, option) => (
                  <label key={choice}>
                    <input type="radio" name={`measurement-${index}`} required checked={answers[index] === option}
                      onChange={() => setAnswers((value) => Object.assign([...value], { [index]: option }))} /> {choice}
                  </label>
                ))}
              </fieldset>
            ))}
            <button className="btn primary" disabled={busy}>Save practice check</button>
            <button className="btn" type="button" disabled={busy} onClick={() => setOpen(false)}>Do this later</button>
          </form>
        ) : <button className="btn" onClick={() => setOpen(true)}>{label}</button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
