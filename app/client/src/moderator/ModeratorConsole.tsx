/*
 * Moderator console (client/moderator.html): review open reports and record an outcome.
 *
 * The moderator key is kept only in this page's memory (React state). It is not saved in the
 * browser, so closing or reloading the tab signs the moderator out. That is deliberate: a shared
 * school computer should not keep access to report transcripts.
 *
 * This page has its own small fetch helper instead of src/api.ts, which manages the learner's
 * anonymous identity. Nothing here creates or reads a learner token.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  REPORT_OUTCOMES, type ApiError, type ReportDetail, type ReportOutcome, type ReportReason, type ReportSummary,
} from '../../../server/src/protocol.ts';

const REASONS: Record<ReportReason, string> = {
  unsafe: 'Something unsafe or upsetting was said',
  personal: 'Someone shared or asked for real personal details',
  conduct_appeal: 'Learner requested a review of their latest practice hold',
  automated_abuse: 'Automatic review · severe phrase matched',
  not_roleplay: 'Partner isn’t taking part in the role-play',
  other: 'Something else, or a bug',
};

const OUTCOMES: Record<ReportOutcome, string> = {
  no_action: 'No rule broken: no action',
  warned: 'Rule broken: warning recorded',
  escalated: 'Safety concern: escalated to a responsible adult',
  duplicate: 'Duplicate or mistaken report',
};

/** Times are shown in Singapore time, whatever the moderator's computer is set to. */
function when(iso: string): string {
  return new Date(iso).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' });
}

/** The console can't be used with this key (wrong, revoked) or on this server (switched off). */
class SignedOut extends Error {}

async function call<T>(key: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/moderation${path}`, {
    ...init,
    headers: { 'X-Moderator-Key': key, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new Error('Can’t reach the MindAlly server.');
  });
  const body = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (res.status === 401) throw new SignedOut(body?.message ?? 'That moderator key is not recognised.');
  if (res.status === 404 && path === '/reports') throw new SignedOut('The moderator console is switched off on this server.');
  if (!res.ok || body === null) throw new Error(body?.message ?? `Something went wrong (error ${res.status}).`);
  return body;
}

/** The moderator console page: key sign-in, open reports, transcript and one review per report. */
export function ModeratorConsole() {
  const [key, setKey] = useState<string | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);

  if (!key) return <SignIn error={signInError} onKey={(k) => { setSignInError(null); setKey(k); }} />;
  return (
    <Console
      moderatorKey={key}
      onSignOut={(reason) => {
        setKey(null);
        setSignInError(reason ?? null);
      }}
    />
  );
}

function SignIn({ error, onKey }: { error: string | null; onKey: (key: string) => void }) {
  const [value, setValue] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onKey(value.trim());
  };
  return (
    <>
      <header><h1>MindAlly · moderator console</h1></header>
      <main>
        <section className="signin">
          <h2>Moderator key</h2>
          <p className="muted">For the MindAlly moderation team only. The key is kept in this tab until you close or reload it.</p>
          <form onSubmit={submit}>
            <input
              type="password" autoComplete="off" aria-label="Moderator key" placeholder="Moderator key"
              value={value} onChange={(e) => setValue(e.target.value)} autoFocus
            />
            <button className="primary" type="submit">Open</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      </main>
    </>
  );
}

function Console({ moderatorKey, onSignOut }: { moderatorKey: string; onSignOut: (reason?: string) => void }) {
  const [reports, setReports] = useState<ReportSummary[] | null>(null);
  const [selected, setSelected] = useState<ReportDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A wrong or revoked key, or a server with the console switched off: back to the key screen.
  const handle = useCallback(
    (err: unknown) => (err instanceof SignedOut ? onSignOut(err.message) : setError((err as Error).message)),
    [onSignOut],
  );

  const refresh = useCallback(async () => {
    try {
      const { reports } = await call<{ reports: ReportSummary[] }>(moderatorKey, '/reports');
      setReports(reports);
      setError(null);
    } catch (err) {
      handle(err);
    }
  }, [moderatorKey, handle]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = async (id: number) => {
    try {
      setSelected(await call<ReportDetail>(moderatorKey, `/reports/${id}`));
      setError(null);
    } catch (err) {
      handle(err);
    }
  };

  const review = async (id: number, outcome: ReportOutcome) => {
    try {
      setSelected(await call<ReportDetail>(moderatorKey, `/reports/${id}/review`, { method: 'POST', body: JSON.stringify({ outcome }) }));
      setError(null);
    } catch (err) {
      handle(err);
    }
    await refresh(); // the reviewed report leaves the open list (also after a 409 from another moderator)
  };

  return (
    <>
      <header>
        <h1>MindAlly · moderator console</h1>
        <button type="button" onClick={() => void refresh()}>Refresh</button>
        <button type="button" onClick={() => onSignOut()}>Sign out</button>
      </header>
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="layout">
          <section aria-label="Open reports">
            <h2>Open reports {reports && `(${reports.length})`}</h2>
            {reports === null ? (
              <p className="muted">Loading…</p>
            ) : reports.length === 0 ? (
              <p className="muted">No open reports.</p>
            ) : (
              <ul className="list">
                {reports.map((r) => (
                  <li key={r.id}>
                    <button type="button" aria-current={selected?.id === r.id} onClick={() => void open(r.id)}>
                      <b>#{r.id} · {REASONS[r.reason]}</b>
                      <span className="muted">{when(r.createdAt)} · {r.reporter} reported {r.reported ?? 'no partner'} · {r.messageCount} messages</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {selected ? (
            <ReportPanel report={selected} onReview={review} />
          ) : (
            <section className="panel"><p className="muted">Choose a report to read it.</p></section>
          )}
        </div>
      </main>
    </>
  );
}

function ReportPanel({ report, onReview }: { report: ReportDetail; onReview: (id: number, outcome: ReportOutcome) => Promise<void> }) {
  const [outcome, setOutcome] = useState<ReportOutcome | ''>('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setOutcome(''), [report.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!outcome) return;
    setBusy(true);
    await onReview(report.id, outcome);
    setBusy(false);
  };

  return (
    <section className="panel" aria-label={`Report ${report.id}`}>
      <h2>Report #{report.id}</h2>
      <dl>
        <dt>Reason</dt><dd>{REASONS[report.reason]}</dd>
        {report.originalHoldId !== undefined && <><dt>Original hold case</dt><dd>#{report.originalHoldId}</dd></>}
        <dt>Sent</dt><dd>{when(report.createdAt)}</dd>
        <dt>Reporter</dt><dd>{report.reporter}</dd>
        <dt>Reported</dt><dd>{report.reported ?? 'No partner (sent outside a practice)'}</dd>
        <dt>Status</dt>
        <dd>
          {report.status === 'open'
            ? 'Open'
            : `Reviewed by ${report.reviewer} on ${when(report.reviewedAt!)}: ${OUTCOMES[report.outcome!]}`}
        </dd>
        <dt>Transcript</dt>
        <dd>{report.transcriptDeletesAt ? `Deleted automatically on ${when(report.transcriptDeletesAt)}` : 'Deleted (retention rule)'}</dd>
      </dl>

      {report.transcript === null ? (
        <p className="muted">The transcript was deleted by the retention rule. The reason and outcome stay on record.</p>
      ) : report.transcript.length === 0 ? (
        <p className="muted">No messages were saved with this report.</p>
      ) : (
        // Roles, not aliases: the two learners swap roles between rounds, so a role is what the
        // transcript reliably records. React escapes the text, so a message can't inject HTML.
        <ol className="transcript" aria-label="Transcript">
          {report.transcript.map((m) => (
            <li key={m.id} className={m.role}><span className="role">{m.role}</span>{m.text}</li>
          ))}
        </ol>
      )}

      {report.status === 'open' && (
        <form className="review" onSubmit={submit}>
          <select aria-label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as ReportOutcome)}>
            <option value="">Choose an outcome…</option>
            {REPORT_OUTCOMES.map((o) => <option key={o} value={o}>{OUTCOMES[o]}</option>)}
          </select>
          <button className="primary" type="submit" disabled={!outcome || busy}>Mark reviewed</button>
        </form>
      )}
    </section>
  );
}
