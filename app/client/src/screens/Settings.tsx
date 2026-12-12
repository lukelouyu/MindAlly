/*
 * Settings, behind the round profile icon on Home (it used to open a small profile sheet).
 *
 *   1. Profile: the alias (the only name a practice partner sees) with "New alias", and the
 *      learner's numbers: practising since, streak, rounds, points.
 *   2. Account: for a guest, Create account / Sign in. With an account: username and school level
 *      (editable), Change password and Sign out.
 *
 * The alias is never typed: "New alias" picks another generated one, so a real name can't reach
 * a practice chat from here.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { PASSWORD_MIN, type HomeContent, type Me, type SchoolLevel } from '../../../server/src/protocol.ts';
import type { MeState } from '../App.tsx';
import { changePassword, loadHomeContent, newAlias, signOut, updateAccount } from '../api.ts';
import { Note, Sheet, Toast, TopBar, type ToastMessage } from '../components.tsx';
import { Icon } from '../icons.tsx';
import { PracticeSafetySettings } from './PracticeSafetySettings.tsx';
import { PracticeLimits } from './PracticeLimits.tsx';
import { navigate } from '../router.ts';
import { PasswordField, SchoolLevelPicker, usernameHint } from './AccountForm.tsx';

/** The Settings screen: alias, numbers, practice safety, practice limits and account. */
export function Settings({ meState, onMe }: { meState: MeState; onMe: (me: Me) => void }) {
  const me = meState.status === 'ready' ? meState.me : null;
  const [copy, setCopy] = useState<HomeContent | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [aliasBusy, setAliasBusy] = useState(false);
  const say = (text: string, kind: ToastMessage['kind'] = 'ok') => setToast({ id: Date.now(), text, kind });

  useEffect(() => {
    let current = true;
    loadHomeContent()
      .then((content) => current && setCopy(content))
      .catch(() => {}); // the privacy note is a nice extra; the screen works without it
    return () => {
      current = false;
    };
  }, []);

  async function pickNewAlias() {
    setAliasBusy(true);
    try {
      onMe(await newAlias());
      say('New alias saved. Partners see it from your next practice.');
    } catch (err) {
      say((err as Error).message, 'error');
    } finally {
      setAliasBusy(false);
    }
  }

  return (
    <div className="screen">
      <div className="view">
        <TopBar title="Settings" onBack={() => navigate('home')} />
        <div className="body scroll">
          {meState.status === 'loading' && <p className="sheet-p">Loading…</p>}
          {meState.status === 'error' && (
            <div className="err" role="alert">
              <span>{meState.message}</span>
              <button onClick={() => window.location.reload()}>Try again</button>
            </div>
          )}

          {me && (
            <div className="settings">
              <section aria-labelledby="set-profile">
                <div className="label" id="set-profile">Your profile</div>
                <div className="set-alias">
                  <div>
                    <h3 className="profile-name">{me.alias}</h3>
                    <small>The only name practice partners see.</small>
                  </div>
                  <button className="btn small" onClick={pickNewAlias} disabled={aliasBusy}>
                    <Icon name="swap" /> New alias
                  </button>
                </div>
                <dl className="profile-facts">
                  <div>
                    <dt>Practising since</dt>
                    <dd>{new Date(me.joinedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
                  </div>
                  <div>
                    <dt>Day streak</dt>
                    <dd>{me.streakDays}</dd>
                  </div>
                  <div>
                    <dt>Rounds done</dt>
                    <dd>{me.roundsDone}</dd>
                  </div>
                </dl>
                {copy && <p className="set-small">{copy.profileNote}</p>}
              </section>

              <PracticeSafetySettings key={me.joinedAt} />

              <PracticeLimits sessions={me.sessions} />

              <section aria-labelledby="set-account">
                <div className="label" id="set-account">Account</div>
                {me.account ? <AccountSettings me={me} onMe={onMe} say={say} /> : <GuestAccount me={me} />}
              </section>
            </div>
          )}
        </div>
      </div>
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}

/** No account yet: what one is for, and the two ways in. */
function GuestAccount({ me }: { me: Me }) {
  return (
    <div className="card set-guest">
      <h3>You’re practising as a guest</h3>
      <p>
        Your {me.points.base + me.points.bonus} points and {me.roundsDone} rounds live on this device only. Create a free
        account to keep them and sign in on another device. It’s optional.
      </p>
      <button className="btn primary" onClick={() => navigate('register')}>
        Create account
      </button>
      <button className="acct-switch" onClick={() => navigate('sign-in')}>
        I already have an account
      </button>
    </div>
  );
}

function AccountSettings({ me, onMe, say }: { me: Me; onMe: (me: Me) => void; say: (text: string, kind?: ToastMessage['kind']) => void }) {
  const account = me.account!;
  const [username, setUsername] = useState(account.username);
  const [schoolLevel, setSchoolLevel] = useState<SchoolLevel | null>(account.schoolLevel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Signed in with a temporary password from an admin: ask for their own straight away.
  const [showPassword, setShowPassword] = useState(account.mustChangePassword);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const nameProblem = usernameHint(username);
  const changed = username !== account.username || schoolLevel !== account.schoolLevel;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!changed || nameProblem || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Send only what changed, so an unchanged username is never re-checked against others.
      const next = await updateAccount({
        ...(username !== account.username ? { username } : {}),
        ...(schoolLevel !== account.schoolLevel ? { schoolLevel } : {}),
      });
      onMe(next);
      say('Saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function doSignOut() {
    setBusy(true);
    try {
      onMe(await signOut());
      navigate('home');
    } catch (err) {
      setConfirmSignOut(false);
      say((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="acct" onSubmit={save} noValidate>
        <div className="field">
          <label htmlFor="set-user">Username</label>
          <input
            id="set-user"
            value={username}
            onChange={(e) => setUsername(e.target.value.trim())}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            aria-invalid={Boolean(nameProblem)}
            aria-describedby="set-user-hint"
          />
          <small id="set-user-hint" className={nameProblem ? 'bad' : ''}>
            {nameProblem ?? 'For signing in. Never shown to practice partners.'}
          </small>
        </div>
        <div className="field">
          <span className="field-label">School level</span>
          <small>Find Support starts with services for you.</small>
          <SchoolLevelPicker value={schoolLevel} onChange={setSchoolLevel} />
        </div>
        {error && (
          <div className="err" role="alert">
            <span>{error}</span>
          </div>
        )}
        <button className="btn primary" type="submit" disabled={!changed || Boolean(nameProblem) || busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>

      <div className="set-rows">
        <button className="navrow" onClick={() => setShowPassword(true)}>
          <span className="ic">
            <Icon name="lock" />
          </span>
          Change password<span className="chev">›</span>
        </button>
        <button className="navrow" style={{ border: 0 }} onClick={() => setConfirmSignOut(true)}>
          <span className="ic">
            <Icon name="next" />
          </span>
          Sign out<span className="chev">›</span>
        </button>
      </div>
      <p className="set-small">
        Account since {new Date(account.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}.
      </p>

      {account.mustChangePassword && !showPassword && (
        <div className="err" role="alert">
          <span>You signed in with a temporary password. Please choose your own.</span>
          <button onClick={() => setShowPassword(true)}>Change</button>
        </div>
      )}

      {showPassword && (
        <PasswordSheet
          temporary={account.mustChangePassword}
          onClose={() => setShowPassword(false)}
          onDone={() => {
            onMe({ ...me, account: { ...account, mustChangePassword: false } });
            say('Password changed. Other devices are signed out.');
          }}
        />
      )}

      {confirmSignOut && (
        <Sheet label="Sign out" onClose={() => setConfirmSignOut(false)}>
          <div className="label" style={{ marginTop: 0 }}>
            Sign out
          </div>
          <p className="sheet-p">
            This device will start fresh as a new guest. Your account keeps its points and rounds: sign in again any time
            with <b>{account.username}</b> and your password.
          </p>
          <div className="set-sheet-btns">
            <button className="btn" onClick={() => setConfirmSignOut(false)}>
              Cancel
            </button>
            <button className="btn danger" onClick={doSignOut} disabled={busy}>
              Sign out
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function PasswordSheet({ temporary, onClose, onDone }: { temporary: boolean; onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !current || next.length < PASSWORD_MIN) return;
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
      onDone();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet label="Change password" onClose={onClose}>
      <form className="acct" onSubmit={submit} noValidate>
        <div className="label" style={{ marginTop: 0 }}>
          Change password
        </div>
        {temporary && <p className="sheet-p">You signed in with a temporary password from the MindAlly team. Choose your own now.</p>}
        <PasswordField
          id="pw-current"
          label={temporary ? 'Temporary password' : 'Current password'}
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
        <PasswordField
          id="pw-new"
          label="New password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters. Other devices will need to sign in again.`}
        />
        {error && (
          <div className="err" role="alert">
            <span>{error}</span>
          </div>
        )}
        <button className="btn primary" type="submit" disabled={busy || !current || next.length < PASSWORD_MIN}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
      <Note>Without an email, a forgotten password can’t be reset. Keep it somewhere safe.</Note>
    </Sheet>
  );
}
