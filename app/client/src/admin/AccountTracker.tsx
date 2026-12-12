/*
 * Account tracker for admins (client/admin.html): look up every optional learner account and
 * keep its data correct. Built like the moderator console:
 *   - the admin key lives only in this page's memory, so reloading or closing the tab signs out;
 *   - its own small fetch helper, so this page never creates or reads a learner identity.
 *
 * Every change goes through the server, which writes it to the audit log with the admin's name.
 * The page never sees a password hash or a device token. A temporary password is shown once, here.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  SCHOOL_LEVELS, type AccountAuditAction, type AccountAuditEntry, type AdminAccount, type ApiError, type SchoolLevel,
  type PilotImpact, type TemporaryPasswordResponse,
} from '../../../server/src/protocol.ts';

const LEVELS: Record<SchoolLevel, string> = {
  sec: 'Secondary', jc: 'JC / MI', poly: 'Poly / ITE', uni: 'University', work: 'Working adult',
};

const ACTIONS: Record<AccountAuditAction, string> = {
  edit: 'Edited',
  temp_password: 'Set a temporary password',
  lock: 'Locked',
  unlock: 'Unlocked',
  delete: 'Deleted the account',
};

/** Times in Singapore time, whatever the admin's computer is set to. */
function when(iso: string | null): string {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' });
}

/** The tracker can't be used with this key (wrong, revoked) or on this server (switched off). */
class SignedOut extends Error {}

async function call<T>(key: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers: { 'X-Admin-Key': key, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new Error('Can’t reach the MindAlly server.');
  });
  const body = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (res.status === 401) throw new SignedOut(body?.message ?? 'That admin key is not recognised.');
  if (res.status === 404 && path.startsWith('/accounts?')) throw new SignedOut('The account tracker is switched off on this server.');
  if (!res.ok || body === null) throw new Error(body?.message ?? `Something went wrong (error ${res.status}).`);
  return body;
}

/**
 * The admin account tracker page: key sign-in, account search, corrections, audit log and pilot impact.
 */
export function AccountTracker() {
  const [key, setKey] = useState<string | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);

  if (!key) return <SignIn error={signInError} onKey={(k) => { setSignInError(null); setKey(k); }} />;
  return (
    <Tracker
      adminKey={key}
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
      <header><h1>MindAlly · account tracker</h1></header>
      <main>
        <section className="signin">
          <h2>Admin key</h2>
          <p className="muted">For MindAlly admins only. The key is kept in this tab until you close or reload it.</p>
          <form onSubmit={submit}>
            <input
              type="password" autoComplete="off" aria-label="Admin key" placeholder="Admin key"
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

function Tags({ account }: { account: AdminAccount }) {
  return (
    <span className="tags">
      {account.lockedAt && <span className="tag warn">Locked</span>}
      {account.mustChangePassword && <span className="tag warn">Temporary password</span>}
      {account.schoolLevel && <span className="tag">{LEVELS[account.schoolLevel]}</span>}
    </span>
  );
}

function Tracker({ adminKey, onSignOut }: { adminKey: string; onSignOut: (reason?: string) => void }) {
  const [search, setSearch] = useState('');
  const [accounts, setAccounts] = useState<AdminAccount[] | null>(null);
  const [selected, setSelected] = useState<{ account: AdminAccount; audit: AccountAuditEntry[] } | null>(null);
  const [recent, setRecent] = useState<AccountAuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handle = useCallback(
    (err: unknown) => (err instanceof SignedOut ? onSignOut(err.message) : setError((err as Error).message)),
    [onSignOut],
  );

  const refresh = useCallback(async (q = '') => {
    try {
      const { accounts } = await call<{ accounts: AdminAccount[] }>(adminKey, `/accounts?q=${encodeURIComponent(q)}`);
      setAccounts(accounts);
      setRecent((await call<{ entries: AccountAuditEntry[] }>(adminKey, '/audit')).entries);
      setError(null);
    } catch (err) {
      handle(err);
    }
  }, [adminKey, handle]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = async (userId: string) => {
    try {
      setSelected(await call<{ account: AdminAccount; audit: AccountAuditEntry[] }>(adminKey, `/accounts/${encodeURIComponent(userId)}`));
      setError(null);
    } catch (err) {
      handle(err);
    }
  };

  /** After a change: reload the list and the open account (or close it if it was deleted). */
  const changed = async (userId: string | null) => {
    await refresh(search);
    if (userId) await open(userId);
    else setSelected(null);
  };

  return (
    <>
      <header>
        <h1>MindAlly · account tracker</h1>
        <button type="button" onClick={() => void changed(selected?.account.userId ?? null)}>Refresh</button>
        <button type="button" onClick={() => onSignOut()}>Sign out</button>
      </header>
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        <ImpactPanel adminKey={adminKey} />
        <div className="layout">
          <section aria-label="Accounts">
            <form className="search" onSubmit={(e) => { e.preventDefault(); void refresh(search); }}>
              <input
                aria-label="Search username or alias" placeholder="Username or alias"
                value={search} onChange={(e) => setSearch(e.target.value)} maxLength={40}
              />
              <button type="submit">Search</button>
            </form>
            <h2>Accounts {accounts && `(${accounts.length}${accounts.length === 200 ? '+' : ''})`}</h2>
            {accounts === null ? (
              <p className="muted">Loading…</p>
            ) : accounts.length === 0 ? (
              <p className="muted">No accounts{search ? ' match that search' : ' yet'}.</p>
            ) : (
              <ul className="list">
                {accounts.map((a) => (
                  <li key={a.userId}>
                    <button type="button" aria-current={selected?.account.userId === a.userId} onClick={() => void open(a.userId)}>
                      <b>{a.username}</b>
                      <span className="muted">{a.alias} · since {when(a.createdAt)}</span>
                      <Tags account={a} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {selected ? (
            <AccountPanel key={selected.account.userId} adminKey={adminKey} {...selected} onChanged={changed} onError={handle} />
          ) : (
            <section className="panel">
              <h2>Recent changes</h2>
              <AuditList entries={recent} showWho />
              <p className="muted">Choose an account to look it up or correct it.</p>
            </section>
          )}
        </div>
      </main>
    </>
  );
}

function ImpactPanel({ adminKey }: { adminKey: string }) {
  const [impact, setImpact] = useState<PilotImpact | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    setBusy(true);
    setError('');
    try {
      setImpact((await call<{ impact: PilotImpact | null }>(adminKey, '/impact')).impact);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const labels = {
    did_it: 'Reported taking the action', tried: 'Tried and found it hard', no_chance: 'No opportunity',
    skipped: 'Chose to skip', unanswered: 'Due without an answer', not_due: 'No due check-in',
  };
  return (
    <section className="panel" aria-label="Pilot impact">
      <h2>Pilot impact</h2>
      <button type="button" onClick={() => void load()} disabled={busy}>Load pilot totals</button>
      {error && <p role="alert">{error}</p>}
      {impact === null && <p role="status">Totals require at least 10 approved participants.</p>}
      {impact && (
        <div aria-live="polite">
          <p>{impact.participants} approved participants</p>
          {impact.pairedScores ? (
            <p>{impact.pairedScores.count} matched responses, {impact.pairedScores.missing} missing.
              Average score before practice {impact.pairedScores.before}/6, after practice {impact.pairedScores.after}/6.</p>
          ) : <p>Paired scores are withheld while a response group is too small.</p>}
          {impact.outcomes ? (
            <table>
              <caption>Latest due check-in per participant</caption>
              <thead><tr><th scope="col">Outcome</th><th scope="col">Participants</th></tr></thead>
              <tbody>{Object.entries(impact.outcomes).map(([key, count]) => (
                <tr key={key}><th scope="row">{labels[key as keyof typeof labels]}</th><td>{count}</td></tr>
              ))}</tbody>
            </table>
          ) : <p>Check-in totals are withheld while an outcome group is too small.</p>}
          <p className="muted">These draft scores and self-reported actions describe the recorded responses. They do not establish the effect of practice.</p>
        </div>
      )}
    </section>
  );
}

function AuditList({ entries, showWho = false }: { entries: AccountAuditEntry[]; showWho?: boolean }) {
  if (entries.length === 0) return <p className="muted">No admin changes yet.</p>;
  return (
    <ul className="audit">
      {entries.map((e) => (
        <li key={e.id}>
          {when(e.at)} · <b>{e.admin}</b> · {ACTIONS[e.action]}{e.fields ? `: ${e.fields}` : ''}
          {showWho && <span className="muted"> · {e.username ?? 'deleted account'} ({e.alias})</span>}
        </li>
      ))}
    </ul>
  );
}

function AccountPanel(props: {
  adminKey: string;
  account: AdminAccount;
  audit: AccountAuditEntry[];
  onChanged: (userId: string | null) => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const { adminKey, account, audit, onChanged, onError } = props;
  const [username, setUsername] = useState(account.username);
  const [level, setLevel] = useState<SchoolLevel | ''>(account.schoolLevel ?? '');
  const [busy, setBusy] = useState(false);
  const [temporary, setTemporary] = useState<string | null>(null); // shown once, then gone with the panel
  const id = encodeURIComponent(account.userId);
  const dirty = username !== account.username || level !== (account.schoolLevel ?? '');

  /** Runs one change; `after` is the account to show next (null after a deletion). */
  const run = async (action: () => Promise<unknown>, after: string | null = account.userId) => {
    setBusy(true);
    try {
      await action();
      await onChanged(after);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {};
    if (username !== account.username) body.username = username.trim();
    if (level !== (account.schoolLevel ?? '')) body.schoolLevel = level || null;
    void run(() => call(adminKey, `/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }));
  };

  const setTemporaryPassword = () => {
    if (!window.confirm(`Set a temporary password for ${account.username}? Their current password stops working and every device they use is signed out.`)) return;
    void run(async () => {
      const res = await call<TemporaryPasswordResponse>(adminKey, `/accounts/${id}/temporary-password`, { method: 'POST', body: '{}' });
      setTemporary(res.temporaryPassword);
    });
  };

  const toggleLock = () => {
    const locking = !account.lockedAt;
    const question = locking
      ? `Lock ${account.username}? They are signed out everywhere and can't sign in until unlocked.`
      : `Unlock ${account.username}? They can sign in again with their password.`;
    if (!window.confirm(question)) return;
    void run(() => call(adminKey, `/accounts/${id}/${locking ? 'lock' : 'unlock'}`, { method: 'POST', body: '{}' }));
  };

  const remove = () => {
    const typed = window.prompt(
      `Delete the account ${account.username}? Its username, password and school level are removed and can't be restored. ` +
      'The device that created it carries on as a guest with its points. Type the username to confirm.',
    );
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== account.username.toLowerCase()) {
      window.alert('The username didn’t match, so nothing was deleted.');
      return;
    }
    void run(() => call(adminKey, `/accounts/${id}`, { method: 'DELETE' }), null);
  };

  return (
    <section className="panel" aria-label={`Account ${account.username}`}>
      <h2>{account.username}</h2>
      <Tags account={account} />
      <dl>
        <dt>Alias</dt><dd>{account.alias} <span className="muted">(what practice partners see)</span></dd>
        <dt>School level</dt><dd>{account.schoolLevel ? LEVELS[account.schoolLevel] : 'Not given'}</dd>
        <dt>Account since</dt><dd>{when(account.createdAt)}</dd>
        <dt>Last sign-in</dt><dd>{when(account.lastSignInAt)}</dd>
        <dt>Other devices</dt><dd>{account.otherDevices}</dd>
        <dt>Rounds · points</dt><dd>{account.roundsDone} · {account.points}</dd>
        <dt>Status</dt>
        <dd>
          {account.lockedAt ? `Locked since ${when(account.lockedAt)}` : 'Active'}
          {account.mustChangePassword ? ' · must choose a new password' : ''}
        </dd>
      </dl>

      <form className="edit" onSubmit={save}>
        <label>
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} autoComplete="off" spellCheck={false} />
        </label>
        <label>
          School level
          <select value={level} onChange={(e) => setLevel(e.target.value as SchoolLevel | '')}>
            <option value="">Not given</option>
            {SCHOOL_LEVELS.map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}
          </select>
        </label>
        <button className="primary" type="submit" disabled={!dirty || busy}>Save corrections</button>
      </form>

      <div className="actions">
        <button type="button" onClick={setTemporaryPassword} disabled={busy}>Set temporary password</button>
        <button type="button" onClick={toggleLock} disabled={busy}>{account.lockedAt ? 'Unlock' : 'Lock'}</button>
        <button type="button" className="danger" onClick={remove} disabled={busy}>Delete account</button>
      </div>

      {temporary && (
        <div className="secret" role="status">
          <p style={{ margin: '0 0 6px' }}>Temporary password, shown only now. Give it to the learner privately:</p>
          <code>{temporary}</code>
          <p className="muted" style={{ margin: '6px 0 0' }}>After signing in, the app asks them to choose their own password.</p>
        </div>
      )}

      <h3>Changes to this account</h3>
      <AuditList entries={audit} />
    </section>
  );
}
