/*
 * Optional account: "Create account" (#/register) and "Sign in" (#/sign-in).
 *
 * Creating an account links this device's anonymous identity, so points, rounds and streak stay.
 * What we ask for is deliberately small (PDPA; many learners are under 18): a made-up username,
 * a password and, if they like, their school level. No real name, email or school name.
 * Practice partners only ever see the generated alias, never the username.
 *
 * Also exports the pieces Settings reuses: the school-level picker and the password field.
 */
import { useState, type FormEvent } from 'react';
import {
  PASSWORD_MIN, SCHOOL_LEVELS, USERNAME_PATTERN, type Me, type SchoolLevel,
} from '../../../server/src/protocol.ts';
import type { MeState } from '../App.tsx';
import { registerAccount, signIn } from '../api.ts';
import { Note, TopBar } from '../components.tsx';
import { Icon } from '../icons.tsx';
import { navigate } from '../router.ts';
import { FILTER_GROUPS } from '../supportFilters.ts';

/** Words for each school level: the same as Find Support's "I am a…" filter, so both always agree. */
const statusOptions = FILTER_GROUPS.find((group) => group.key === 'status')!.options;
/** Display text for each school level. */
export const SCHOOL_LEVEL_LABEL = Object.fromEntries(
  SCHOOL_LEVELS.map((level) => [level, statusOptions.find(([value]) => value === level)?.[1] ?? level]),
) as Record<SchoolLevel, string>;

/** Optional school level: one tap to pick, tap again (or "Prefer not to say") to clear. */
export function SchoolLevelPicker({ value, onChange }: { value: SchoolLevel | null; onChange: (level: SchoolLevel | null) => void }) {
  const choices: [SchoolLevel | null, string][] = [...SCHOOL_LEVELS.map((l) => [l, SCHOOL_LEVEL_LABEL[l]] as [SchoolLevel, string]), [null, 'Prefer not to say']];
  return (
    <div className="opts" role="radiogroup" aria-label="School level">
      {choices.map(([level, label]) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={value === level}
          className={`opt ${value === level ? 'on' : ''}`}
          onClick={() => onChange(level)}
        >
          {label}
          {value === level && <Icon name="check" />}
        </button>
      ))}
    </div>
  );
}

/** A password box with a Show / Hide button, so learners can check what they typed on a phone. */
export function PasswordField(props: { id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label}</label>
      <div className="field-pw">
        <input
          id={props.id}
          type={shown ? 'text' : 'password'}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          autoComplete={props.autoComplete}
          maxLength={128}
          aria-describedby={props.hint ? `${props.id}-hint` : undefined}
        />
        <button type="button" className="field-show" onClick={() => setShown((s) => !s)} aria-pressed={shown}>
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
      {props.hint && <small id={`${props.id}-hint`}>{props.hint}</small>}
    </div>
  );
}

/** What's wrong with the username, checked as they type (the server checks again). */
export function usernameHint(username: string): string | null {
  if (!username || USERNAME_PATTERN.test(username)) return null;
  return '3–20 letters, numbers or _, starting with a letter.';
}

/**
 * Create-account or sign-in form.
 *
 * @param mode Which form to show.
 * @param onMe Called with the learner's details after success.
 */
export function AccountForm({ mode, meState, onMe }: { mode: 'register' | 'sign-in'; meState: MeState; onMe: (me: Me) => void }) {
  const me = meState.status === 'ready' ? meState.me : null;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [schoolLevel, setSchoolLevel] = useState<SchoolLevel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const registering = mode === 'register';

  // Already has an account (e.g. Back after registering): nothing to do here.
  if (me?.account) {
    return (
      <div className="screen">
        <div className="view">
          <TopBar title="Your account" onBack={() => navigate('home')} />
          <div className="body scroll">
            <div className="acct">
              <p className="sheet-p">You’re signed in as <b>{me.account.username}</b>.</p>
              <button className="btn primary" onClick={() => navigate('settings')}>Open settings</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const nameProblem = usernameHint(username);
  const ready = registering
    ? !nameProblem && username.length >= 3 && password.length >= PASSWORD_MIN
    : username.length > 0 && password.length > 0;
  // Signing in switches this device to the account; a guest's progress here doesn't move with it.
  const guestProgress = !registering && me && (me.roundsDone > 0 || me.points.base > 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = registering ? await registerAccount({ username, password, schoolLevel }) : await signIn(username, password);
      setPassword(''); // don't keep the password in memory longer than needed
      onMe(next);
      navigate('settings'); // Settings asks for a new password straight away if this one was temporary
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen">
      <div className="view">
        <TopBar title={registering ? 'Create account' : 'Sign in'} onBack={() => navigate('home')} />
        <div className="body scroll">
          <form className="acct" onSubmit={submit} noValidate>
            {registering ? (
              <p className="sheet-p">
                Optional. An account keeps your points, rounds and streak{me ? ` as ${me.alias}` : ''}, and lets you sign in on
                another device. You can keep practising without one.
              </p>
            ) : (
              <p className="sheet-p">Sign in to carry on with your account’s points, rounds and streak on this device.</p>
            )}

            <div className="field">
              <label htmlFor="acct-user">Username</label>
              <input
                id="acct-user"
                value={username}
                onChange={(e) => setUsername(e.target.value.trim())}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={20}
                aria-invalid={registering && Boolean(nameProblem)}
                aria-describedby="acct-user-hint"
              />
              <small id="acct-user-hint" className={registering && nameProblem ? 'bad' : ''}>
                {registering ? (nameProblem ?? 'Make one up. Not your real name, school or email.') : 'Not your alias: the name you made up.'}
              </small>
            </div>

            <PasswordField
              id="acct-pw"
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete={registering ? 'new-password' : 'current-password'}
              hint={registering ? `At least ${PASSWORD_MIN} characters. A short phrase is easy to remember.` : undefined}
            />

            {registering && (
              <div className="field">
                <span className="field-label" id="acct-level">School level (optional)</span>
                <small>Find Support starts with services for you. Never shown to anyone.</small>
                <SchoolLevelPicker value={schoolLevel} onChange={setSchoolLevel} />
              </div>
            )}

            {guestProgress && (
              <p className="acct-warn" role="note">
                This device’s guest progress ({me.roundsDone} rounds, {me.points.base + me.points.bonus} points) stays with
                the guest, not your account. To keep it, create an account instead.
              </p>
            )}

            {error && (
              <div className="err" role="alert">
                <span>{error}</span>
              </div>
            )}

            <button className="btn primary" type="submit" disabled={!ready || busy}>
              {busy ? (registering ? 'Creating…' : 'Signing in…') : registering ? 'Create account' : 'Sign in'}
            </button>

            <button type="button" className="acct-switch" onClick={() => navigate(registering ? 'sign-in' : 'register')}>
              {registering ? 'I already have an account' : 'New here? Create an account'}
            </button>

            <Note>
              Practice partners only ever see your alias, never your username. There’s no email, so we can’t reset a
              forgotten password: keep it somewhere safe.
            </Note>
          </form>
        </div>
      </div>
    </div>
  );
}
