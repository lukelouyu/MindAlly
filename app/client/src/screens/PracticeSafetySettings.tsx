import { useEffect, useState } from 'react';
import { conductAppealStatus, loadPracticeBlocks, removePracticeBlock, submitConductAppeal } from '../api.ts';

/** Settings section: blocked partners and the conduct-hold review request. */
export function PracticeSafetySettings() {
  const [appeal, setAppeal] = useState<Awaited<ReturnType<typeof conductAppealStatus>> | null>(null);
  const [blocks, setBlocks] = useState<Awaited<ReturnType<typeof loadPracticeBlocks>>['blocks'] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    Promise.all([conductAppealStatus(), loadPracticeBlocks()]).then(([status, list]) => {
      if (!current) return;
      setAppeal(status);
      setBlocks(list.blocks);
    }).catch((err: Error) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, []);

  async function submitAppeal() {
    setBusy(true);
    setError('');
    try {
      setAppeal(await submitConductAppeal());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function unblock(id: string) {
    setBusy(true);
    setError('');
    try {
      setBlocks((await removePracticeBlock(id)).blocks);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="learning" aria-labelledby="practice-safety-settings">
      <h2 id="practice-safety-settings">Practice safety</h2>
      {blocks && (blocks.length ? (
        <ul>
          {blocks.map(({ id, alias }) => <li key={id}>
            {alias} <button className="btn small" disabled={busy} onClick={() => void unblock(id)} aria-label={`Unblock ${alias}`}>Unblock</button>
          </li>)}
        </ul>
      ) : <p>No blocked practice partners.</p>)}
      {appeal?.available && (
        <>
          <p>If your latest conduct hold was a mistake, you can request a review. Requests are queued for the team.</p>
          <button className="btn" disabled={busy} onClick={() => void submitAppeal()}>Request a review</button>
        </>
      )}
      {appeal?.status && (
        <p role="status">{appeal.status === 'open' ? 'Your review request is waiting for the team.' : 'The team has reviewed your request.'}</p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
