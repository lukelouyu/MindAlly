/*
 * Foundational learning: five lessons, each with one question, then the knowledge check
 * (pass mark 4 of 5) that opens live practice. Answers are marked on the server.
 */
import { useEffect, useState } from 'react';
import type { LearningStatus } from '../../../server/src/protocol.ts';
import type { MeState } from '../App.tsx';
import { loadLearning, saveAssessment, saveLesson } from '../api.ts';
import { TopBar } from '../components.tsx';
import { MeasurementCard } from './MeasurementCard.tsx';
import { navigate } from '../router.ts';

/** Foundational learning: the five lessons, the knowledge check and the learner's progress. */
export function Learning({ meState }: { meState: MeState }) {
  const [data, setData] = useState<LearningStatus | null>(null);
  const [lesson, setLesson] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [assessing, setAssessing] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (meState.status !== 'ready') return;
    let current = true;
    loadLearning().then((value) => {
      if (current) setData(value);
    }).catch((error: Error) => {
      if (current) setStatus(error.message);
    });
    return () => { current = false; };
  }, [meState]);

  async function answer(index: number) {
    if (lesson === null) return;
    setBusy(true);
    try {
      const progress = await saveLesson(lesson, index);
      setData((value) => value && { ...value, ...progress });
      setLesson(null);
      setStatus('Knowledge check completed.');
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    try {
      const progress = await saveAssessment(answers, agreed);
      setData((value) => value && { ...value, ...progress });
      setAssessing(false);
      const total = data?.assessment.length ?? 0;
      setStatus(progress.score !== null && progress.score >= Math.ceil(total * 0.8)
        ? 'Assessment passed.'
        : 'Review the lessons and try the assessment again when you feel ready.');
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const current = lesson === null ? null : data?.lessons[lesson];
  const canPractice = data && (!data.pilotRequired || data.passed);
  return (
    <div className="screen">
      <div className="view">
        <TopBar title="MindAlly Learning" onBack={() => navigate('home')} />
        <main className="body learning">
          <h1>Learn to listen</h1>
          <p>Practise with fictional situations at your own pace. Educational content is pending professional review.</p>
          {meState.status === 'error' && <p role="alert">{meState.message}</p>}
          {data && (
            <>
              <label htmlFor="learning-progress">Lessons completed · {data.completed.length} of {data.lessons.length}</label>
              <progress id="learning-progress" value={data.completed.length} max={data.lessons.length} />
              {current ? (
                <section className="learning-card" aria-labelledby="lesson-title">
                  <h2 id="lesson-title">{current.title}</h2>
                  <p>{current.explanation}</p>
                  <p>{current.example}</p>
                  <h3>{current.prompt}</h3>
                  {current.choices.map((choice, index) => (
                    <button className="btn" key={choice} disabled={busy} onClick={() => void answer(index)}>{choice}</button>
                  ))}
                  <button className="btn" disabled={busy} onClick={() => setLesson(null)}>All lessons</button>
                </section>
              ) : assessing ? (
                <form className="learning-card" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
                  <h2>Knowledge assessment</h2>
                  <p>The demonstration pass mark is 80%. You can review the lessons and retry.</p>
                  {data.assessment.map(({ prompt, choices }, index) => (
                    <fieldset key={prompt} disabled={busy}>
                      <legend>{prompt}</legend>
                      {choices.map((choice, option) => (
                        <label key={choice}>
                          <input required name={`question-${index}`} type="radio" checked={answers[index] === option}
                            onChange={() => setAnswers((value) => Object.assign([...value], { [index]: option }))} /> {choice}
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <details>
                    <summary>Practice safety rules</summary>
                    <ul>{data.safetyAgreement.map((rule) => <li key={rule}>{rule}</li>)}</ul>
                  </details>
                  <label><input type="checkbox" required checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /> I have read and agree to the practice safety rules.</label>
                  <button className="btn primary" disabled={busy}>Submit assessment</button>
                  <button className="btn" type="button" disabled={busy} onClick={() => setAssessing(false)}>All lessons</button>
                </form>
              ) : (
                <>
                  {data.lessons.map(({ title }, index) => (
                    <button key={title} className="btn" onClick={() => { setLesson(index); setStatus(''); }}>
                      {title}{data.completed.includes(index) ? ' · Completed' : ''}
                    </button>
                  ))}
                  <button className="btn primary" disabled={data.completed.length !== data.lessons.length}
                    onClick={() => { setAnswers([]); setAgreed(false); setStatus(''); setAssessing(true); }}>Take the assessment</button>
                  <section className="learning-card" aria-labelledby="progress-title">
                    <h2 id="progress-title">Your progress</h2>
                    {data.score !== null && <p>Latest assessment · {data.score}/{data.assessment.length}</p>}
                    {meState.status === 'ready' && <p>Practice rounds completed · {meState.me.roundsDone}</p>}
                  </section>
                  <MeasurementCard />
                  {data.passed && <p>Foundational learning completed.</p>}
                  {data.pilotRequired && !data.passed && (
                    <p>Live practice opens once you pass the assessment.</p>
                  )}
                  {canPractice && <a className="btn primary" href="#/practice">Go to live practice</a>}
                </>
              )}
            </>
          )}
          {!data && !status && meState.status !== 'error' && <p role="status">Loading lessons…</p>}
          <p role="status">{status}</p>
          <a href="#/solo">Try untimed solo practice</a>
          <a href="#/support">Find Support</a>
        </main>
      </div>
    </div>
  );
}
