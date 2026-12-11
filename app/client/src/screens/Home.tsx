/*
 * Home, matching the Home mockup and the prototype (prototype/app.js, VIEWS.home):
 * green header with "Hello", points, Let's practise, then Find Support
 * and Community forum (later phase), and finally mindfulness and coping strategies.
 *
 * The whole page, green header included, is one scrolling column. The header is alive
 * (useHomeHeader): pull down at the top to stretch it and refresh, and as you scroll down
 * its curve flattens and the greeting hands over to a slim green bar at the top.
 *
 * Everything in the header is real data: the streak and the profile come from /api/me (worked
 * out from saved rounds), and the greeting lines come from /api/home (server/seed/home.json).
 */
import { useCallback, useEffect, useState } from 'react';
import type { HomeContent } from '../../../server/src/protocol.ts';
import type { MeState } from '../App.tsx';
import { loadHomeContent } from '../api.ts';
import { Sheet } from '../components.tsx';
import { Icon } from '../icons.tsx';
import { PULL_TEXT, useHomeHeader } from '../useHomeHeader.ts';
import { navigate } from '../router.ts';
import { Strategies } from './Strategies.tsx';

type OpenSheet = null | 'forum' | 'profile';

/** Which greeting line fits the device's clock right now. */
function partOfDay(hour = new Date().getHours()): keyof HomeContent['greetings'] {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

export function Home({ meState, onRefresh }: { meState: MeState; onRefresh: () => Promise<void> }) {
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [copy, setCopy] = useState<HomeContent | null>(null);
  const [contentVersion, setContentVersion] = useState(0); // bumped by pull-to-refresh: reload all content
  const me = meState.status === 'ready' ? meState.me : null;
  const show = (n: number | undefined) => (me ? String(n) : '–'); // a dash while loading

  useEffect(() => {
    let current = true;
    loadHomeContent()
      .then((content) => current && setCopy(content))
      .catch(() => {}); // no greeting line is fine; the header keeps its height either way
    return () => {
      current = false;
    };
  }, [contentVersion]);

  // Pull-to-refresh reloads the learner's numbers and every piece of content on Home.
  const refreshAll = useCallback(async () => {
    await onRefresh();
    setContentVersion((n) => n + 1);
  }, [onRefresh]);
  const header = useHomeHeader(refreshAll);
  const hello = `Hello${me ? `, ${me.alias}` : ''}.`;
  const streak = me?.streakDays ?? 0;

  return (
    <div className="screen">
      <div className={`view home-view${header.status === 'refreshing' ? ' is-refreshing' : ''}`} ref={header.viewRef}>
        {/* Slim bar that takes over once the big header has scrolled away. */}
        <div className="home-bar" ref={header.barRef} aria-hidden="true">
          <span>{hello}</span>
        </div>

        <div className="body home-scroll" ref={header.scrollRef}>
          <header className="home-head" ref={header.headRef}>
            <div className="home-head-bg" aria-hidden="true" />
            <div className="home-util">
              {/* Hidden (not removed) while loading, so nothing jumps when it arrives. */}
              <span className="home-streak" style={{ visibility: me ? 'visible' : 'hidden' }}>
                <Icon name="spark" />
                {streak > 0 ? `${streak}-day streak` : 'Start a streak today'}
              </span>
              <button className="home-ic" aria-label="Your profile" onClick={() => setSheet('profile')} disabled={!me}>
                <Icon name="user" />
              </button>
            </div>
            <div className="home-hello-wrap">
              <h1 className="home-hello">{hello}</h1>
              <p className="home-greet">{copy?.greetings[partOfDay()] ?? ''}</p>
            </div>
            <div className={`ptr ptr-${header.status}`} role="status" aria-live="polite">
              <div className="ptr-in">
                {header.status === 'done' ? (
                  <span className="ptr-ok">
                    <Icon name="check" />
                  </span>
                ) : (
                  <svg className="ptr-ring" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                    <circle cx="11" cy="11" r="9" className="ptr-track" />
                    <circle cx="11" cy="11" r="9" className="ptr-arc" />
                  </svg>
                )}
                <span className="ptr-text">{PULL_TEXT[header.status]}</span>
              </div>
            </div>
          </header>

          <main className="home-main">
            {meState.status === 'error' && (
              <div className="err" role="alert">
                <span>{meState.message}</span>
                <button onClick={() => window.location.reload()}>Try again</button>
              </div>
            )}

            {/* Left: base points. Right: bonus and rounds, in the same number-over-label style,
                with the last lines of both columns on one baseline. */}
            <div className="home-pts">
              <div className="home-stat">
                <div className="label" style={{ margin: 0 }}>
                  Your points
                </div>
                <div className="home-big">{show(me?.points.base)}</div>
                <small>Base points</small>
              </div>
              <div className="home-side">
                <div className="home-stat">
                  <b>+{show(me?.points.bonus)}</b>
                  <small>Rating bonus</small>
                </div>
                <div className="home-stat">
                  <b>{show(me?.roundsDone)}</b>
                  <small>Rounds done</small>
                </div>
              </div>
            </div>

            <button className="btn primary home-cta" onClick={() => navigate('practice')}>
              <Icon name="heart" /> Let's practise
            </button>

            <nav aria-label="More">
              <button className="navrow" onClick={() => navigate('support')}>
                <span className="ic">
                  <Icon name="buoy" />
                </span>
                Find Support<span className="chev">›</span>
              </button>
              <button className="navrow" style={{ border: 0 }} onClick={() => setSheet('forum')}>
                <span className="ic">
                  <Icon name="chat" />
                </span>
                Community forum<span className="later">Later</span>
                <span className="chev">›</span>
              </button>
            </nav>

            <Strategies reloadKey={contentVersion} />
          </main>
        </div>
      </div>

      {sheet === 'profile' && me && (
        <Sheet label="Your profile" onClose={() => setSheet(null)}>
          <div className="label" style={{ marginTop: 0 }}>
            Your profile
          </div>
          <h3 className="profile-name">{me.alias}</h3>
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
          {copy && <p className="sheet-p">{copy.profileNote}</p>}
          <button className="btn primary" onClick={() => setSheet(null)}>
            Done
          </button>
        </Sheet>
      )}

      {/* Same wording as the prototype's forum sheet (deck: "Forum (KIV)"). */}
      {sheet === 'forum' && (
        <Sheet label="Community forum" onClose={() => setSheet(null)}>
          <div className="label" style={{ marginTop: 0 }}>
            Community forum · later phase
          </div>
          <p className="sheet-p">
            A moderated space to share experiences, learn peer-support tips from other users, and tell the team about bugs.
            It launches only with trained moderators, community rules and a reporting process.
          </p>
          <button className="btn primary" onClick={() => setSheet(null)}>
            OK
          </button>
        </Sheet>
      )}
    </div>
  );
}
