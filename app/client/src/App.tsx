/*
 * App shell: loads this device's anonymous identity once, then shows the screen for the
 * current route. Find Support never waits for the identity, so help is reachable even
 * if something goes wrong (test plan Q01: "directory opens before a check").
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Me } from '../../server/src/protocol.ts';
import { loadMe } from './api.ts';
import { useRoute } from './router.ts';
import { FindSupport } from './screens/FindSupport.tsx';
import { Home } from './screens/Home.tsx';
import { AccountForm } from './screens/AccountForm.tsx';
import { Practice } from './screens/Practice.tsx';
import { Settings } from './screens/Settings.tsx';
import { SoloPractice } from './screens/SoloPractice.tsx';
import { Learning } from './screens/Learning.tsx';
import { About } from './screens/About.tsx';
import { Splash } from './Splash.tsx';

/** The device's identity as App knows it: still loading, ready, or failed with a message. */
export type MeState = { status: 'loading' } | { status: 'ready'; me: Me } | { status: 'error'; message: string };

/** The learner app: loads the identity once, shows the screen for the hash route, and the splash. */
export function App() {
  const route = useRoute();
  const previousRoute = useRef(route);
  useLayoutEffect(() => {
    if (previousRoute.current === route) return;
    previousRoute.current = route;
    const title = document.querySelector<HTMLElement>('.screen .topbar h2, .screen h1');
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }, [route]);
  const [meState, setMeState] = useState<MeState>({ status: 'loading' });
  // Opening animation once per app start. Skipped when the app opens on Find Support, so help
  // is on screen immediately.
  const [showSplash, setShowSplash] = useState(() => route !== 'support');
  const hideSplash = useCallback(() => setShowSplash(false), []);

  useEffect(() => {
    let cancelled = false; // ignore a late answer if the component has gone (StrictMode runs effects twice)
    loadMe()
      .then((me) => !cancelled && setMeState({ status: 'ready', me }))
      .catch((err: Error) => !cancelled && setMeState({ status: 'error', message: err.message }));
    return () => {
      cancelled = true;
    };
  }, [route]);

  // Pull-to-refresh on Home, and after each saved practice round (so Home's rounds count is current). Keeps the numbers on screen while loading (no flash of dashes);
  // on failure the old numbers stay and the error goes back to Home, which shows "Couldn't update".
  const refreshMe = useCallback(async () => {
    const me = await loadMe();
    setMeState({ status: 'ready', me });
  }, []);

  // Settings and the account screens hand back the learner's new details after a change.
  const setMe = useCallback((me: Me) => setMeState({ status: 'ready', me }), []);
  const schoolLevel = meState.status === 'ready' ? (meState.me.account?.schoolLevel ?? null) : null;

  let screen;
  switch (route) {
    case 'support':
      screen = <FindSupport schoolLevel={schoolLevel} />;
      break;
    case 'solo':
      screen = <SoloPractice />;
      break;
    case 'learn':
      screen = <Learning meState={meState} />;
      break;
    case 'about':
      screen = <About />;
      break;
    case 'settings':
      screen = <Settings meState={meState} onMe={setMe} />;
      break;
    case 'register':
    case 'sign-in':
      screen = <AccountForm mode={route} meState={meState} onMe={setMe} />;
      break;
    case 'practice':
      screen = <Practice meState={meState} onRoundSaved={refreshMe} />;
      break;
    default:
      screen = <Home meState={meState} onRefresh={refreshMe} />;
  }
  // The splash sits on top of the first screen, which is already rendered underneath it:
  // that is what lets the green land exactly on Home's header.
  return (
    <>
      {screen}
      {showSplash && <Splash onDone={hideSplash} />}
    </>
  );
}
