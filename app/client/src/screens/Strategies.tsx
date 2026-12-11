/*
 * Home's "Mindfulness & coping strategies" section (layout inspired by mindline.sg):
 * topic pills in a sideways row, swipeable cards for the chosen topic, and a bottom sheet
 * with the full exercise when a card is tapped.
 *
 * Every word comes from the server (GET /api/strategies), which reads it from the database.
 * The database is filled from server/seed/strategies.json by `npm run content:seed`.
 */
import { useEffect, useState } from 'react';
import type { StrategiesContent, Strategy } from '../../../server/src/protocol.ts';
import { loadStrategies } from '../api.ts';
import { ScrollRow, Sheet } from '../components.tsx';
import { Icon, isIconName } from '../icons.tsx';
import { navigate } from '../router.ts';

type LoadState = { status: 'loading' } | { status: 'ready'; content: StrategiesContent } | { status: 'error'; message: string };
const TINTS = ['mint', 'peach', 'lemon', 'sky'];

/**
 * Scrolls the pill row sideways just enough to show the tapped pill in full, clear of the
 * faded edges. Only the row moves, never the page.
 */
function revealPill(pill: HTMLElement) {
  const track = pill.parentElement;
  if (!track) return;
  const CLEAR_LEFT = 44; // left fade
  const CLEAR_RIGHT = 60; // right fade
  const start = pill.offsetLeft; // offsetParent is the .hscroll wrapper, which lines up with the track
  const end = start + pill.offsetWidth;
  let target = track.scrollLeft;
  if (start - CLEAR_LEFT < track.scrollLeft) target = start - CLEAR_LEFT;
  else if (end + CLEAR_RIGHT > track.scrollLeft + track.clientWidth) target = end + CLEAR_RIGHT - track.clientWidth;
  if (target === track.scrollLeft) return;
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  track.scrollTo({ left: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' });
}

/** `reloadKey`: change it (e.g. after pull-to-refresh on Home) to fetch the content again. */
export function Strategies({ reloadKey = 0 }: { reloadKey?: number }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [topic, setTopic] = useState<string | null>(null);
  const [open, setOpen] = useState<Strategy | null>(null);

  useEffect(() => {
    let current = true; // ignore an answer that arrives after a newer request or after leaving Home
    loadStrategies()
      .then((content) => current && setState({ status: 'ready', content }))
      // A failed reload keeps the cards already on screen; only a first load shows the error.
      .catch((err: Error) => current && setState((prev) => (prev.status === 'ready' ? prev : { status: 'error', message: err.message })));
    return () => {
      current = false;
    };
  }, [reloadKey, attempt]);

  if (state.status !== 'ready') {
    return (
      <section className="strat" aria-label="Coping strategies" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' ? (
          <p className="loading" role="status">
            Loading strategies…
          </p>
        ) : (
          <div className="err" role="alert">
            <span>{state.message}</span>
            <button
              onClick={() => {
                setState({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
      </section>
    );
  }

  const { copy, topics, strategies } = state.content;
  // Keep the chosen topic if it still exists after a reload, otherwise show the first one.
  const shown = topics.some((t) => t.id === topic) ? topic : (topics[0]?.id ?? null);
  const cards = strategies.filter((s) => s.topic === shown);

  return (
    <section className="strat" aria-labelledby="strat-heading">
      <div className="label">{copy.label}</div>
      <h3 id="strat-heading">{copy.heading}</h3>

      <ScrollRow label="topics" className="topic-row" arrows={false}>
        {topics.map((t) => (
          <button
            key={t.id}
            className={`topic-pill ${t.id === shown ? 'on' : ''}`}
            aria-pressed={t.id === shown}
            onClick={(e) => {
              setTopic(t.id);
              revealPill(e.currentTarget);
            }}
          >
            {t.label}
          </button>
        ))}
      </ScrollRow>

      <ScrollRow label="strategies" className="strat-row" resetKey={shown ?? ''}>
        {cards.map((s) => (
          <button key={s.id} className={`strat-card t-${TINTS.includes(s.tint) ? s.tint : 'mint'}`} onClick={() => setOpen(s)}>
            <span className="strat-kicker">{s.kicker}</span>
            <span className="strat-sum">{s.summary}</span>
            <span className="strat-min">{s.minutes} min</span>
            <span className="strat-ic">
              <Icon name={isIconName(s.icon) ? s.icon : 'leaf'} />
            </span>
          </button>
        ))}
      </ScrollRow>

      {open && (
        <Sheet label={open.title} onClose={() => setOpen(null)}>
          <div className="strat-detail">
            <div className="label" style={{ marginTop: 0 }}>
              {open.kicker} · {open.minutes} min
            </div>
            <h3>{open.title}</h3>
            <p className="sheet-p">{open.intro}</p>
            <ol className="strat-steps">
              {open.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className="note strat-help">
              <span>{copy.helpNote}</span>
            </div>
            <div className="strat-actions">
              <button className="btn" onClick={() => navigate('support')}>
                Find Support
              </button>
              <button className="btn primary" onClick={() => setOpen(null)}>
                Done
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </section>
  );
}
