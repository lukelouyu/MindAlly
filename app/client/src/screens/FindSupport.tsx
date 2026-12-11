/*
 * Find Support, based on the prototype (prototype/app.js, guideInner) and deck slides 10–11:
 *   1. "Get urgent help" bar, always first whatever the filters; tap it for the 24/7 lines
 *   2. Four filter chips; each opens a bottom sheet, so the results start near the top
 *   3. Result cards: the whole card opens the official page, the round icon shares it
 *      (the "digital to real-world support" bridge in the finals proposal)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CrisisLine, SchoolLevel, SupportDirectory, SupportService } from '../../../server/src/protocol.ts';
import { loadSupport } from '../api.ts';
import { Sheet, Toast, TopBar, type ToastMessage } from '../components.tsx';
import { Icon } from '../icons.tsx';
import { navigate } from '../router.ts';
import {
  ANY, COST_LABEL, FILTER_GROUPS, NO_FILTERS, TYPE_LABEL, fitsFilters, type FilterKey, type Filters,
} from '../supportFilters.ts';

type LoadState = { status: 'loading' } | { status: 'ready'; dir: SupportDirectory } | { status: 'error'; message: string };

// Shown before (or if) the directory loads, so the 24/7 lines are never missing.
const FALLBACK_CRISIS: CrisisLine[] = [
  { name: 'National mindline 1771', detail: '24/7 · trained counsellors', actions: [{ label: 'Call 1771', href: 'tel:1771' }], source: '' },
  { name: 'Samaritans of Singapore (SOS)', detail: '24-hour hotline', actions: [{ label: 'Call 1767', href: 'tel:1767' }], source: '' },
];

/**
 * `schoolLevel`: from the learner's optional account (Settings). When known, "I am a…" starts on
 * it; the learner can change or clear it like any filter. Never waits for it: help shows at once.
 */
export function FindSupport({ schoolLevel = null }: { schoolLevel?: SchoolLevel | null }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [filters, setFilters] = useState<Filters>(() => (schoolLevel ? { ...NO_FILTERS, status: schoolLevel } : NO_FILTERS));
  // Opened straight from a link, the learner's details arrive after this screen: apply the level
  // then, unless they have already picked filters themselves.
  const [presetDone, setPresetDone] = useState(Boolean(schoolLevel));
  useEffect(() => {
    if (presetDone || !schoolLevel) return;
    setPresetDone(true);
    setFilters((current) => (Object.values(current).every((v) => v === ANY) ? { ...current, status: schoolLevel } : current));
  }, [schoolLevel, presetDone]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [openFilter, setOpenFilter] = useState<FilterKey | null>(null);

  // Each load gets a number. Only the newest load may update the screen, so a slow first
  // request can never overwrite a later retry, and nothing updates after leaving the screen.
  const latestLoad = useRef(0);
  const load = useCallback(() => {
    const id = ++latestLoad.current;
    setState({ status: 'loading' });
    loadSupport()
      .then((dir) => id === latestLoad.current && setState({ status: 'ready', dir }))
      .catch((err: Error) => id === latestLoad.current && setState({ status: 'error', message: err.message }));
  }, []);
  useEffect(() => {
    load();
    return () => {
      latestLoad.current++; // leaving the screen: ignore any answer still on its way
    };
  }, [load]);

  const results = useMemo(
    () => (state.status === 'ready' ? state.dir.services.filter((s) => fitsFilters(s, filters)) : []),
    [state, filters],
  );
  const anyFilterOn = Object.values(filters).some((v) => v !== ANY);
  const crisis = state.status === 'ready' ? state.dir.crisis : FALLBACK_CRISIS;
  const showToast = useCallback((text: string, kind: ToastMessage['kind']) => setToast({ id: Date.now(), text, kind }), []);

  return (
    <div className="screen">
      <div className="view">
        <TopBar title="Find Support" onBack={() => navigate('home')} />
        <div className="body scroll">
          <div className="guide">
            <UrgentHelp crisis={crisis} />

            {/* Four filter chips in a 2 x 2 grid, so they always fit the screen. A chip names its
                filter, or shows the choice once one is picked (shortened with … if long). */}
            <div className="fbar" role="group" aria-label="Filters">
              {FILTER_GROUPS.map((group) => {
                const value = filters[group.key];
                const on = value !== ANY;
                const option = group.options.find(([v]) => v === value);
                const text = on && option ? (option[2] ?? option[1]) : group.chip;
                const full = on && option ? option[1] : 'any';
                return (
                  <button
                    key={group.key}
                    className={`fchip ${on ? 'on' : ''}`}
                    aria-haspopup="dialog"
                    aria-label={`${group.chip}: ${full}`}
                    onClick={() => setOpenFilter(group.key)}
                  >
                    <span className="fchip-txt">{text}</span>
                    <Icon name="down" />
                  </button>
                );
              })}
            </div>

            <section className="results" aria-label="Results">
              {state.status === 'loading' && (
                <div className="loading" role="status">
                  Loading services…
                </div>
              )}
              {state.status === 'error' && (
                <div className="err" role="alert">
                  <span>{state.message}</span>
                  <button onClick={load}>Try again</button>
                </div>
              )}
              {state.status === 'ready' && (
                <>
                  <div className="results-head">
                    <span className="count" aria-live="polite">
                      {results.length} option{results.length === 1 ? '' : 's'} for you
                    </span>
                    {anyFilterOn && (
                      <button className="text-btn" onClick={() => setFilters(NO_FILTERS)}>
                        Clear filters
                      </button>
                    )}
                  </div>
                  {results.length === 0 ? (
                    <div className="empty">
                      Nothing matches all your filters yet. Clear one to see more, or open “Get urgent help” above for
                      the 24/7 lines.
                    </div>
                  ) : (
                    results.map((s) => <ServiceCard key={s.id} s={s} onToast={showToast} />)
                  )}
                  <div className="srcnote">
                    Listings checked on {formatDate(state.dir.checkedOn)} against each provider’s official page. In an
                    emergency, call 995.
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
      {openFilter && (
        <FilterSheet
          group={FILTER_GROUPS.find((g) => g.key === openFilter)!}
          value={filters[openFilter]}
          onPick={(value) => {
            setFilters((f) => ({ ...f, [openFilter]: value }));
            setOpenFilter(null);
          }}
          onClose={() => setOpenFilter(null)}
        />
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function ServiceCard({ s, onToast }: { s: SupportService; onToast: (text: string, kind: 'ok' | 'error') => void }) {
  const [busy, setBusy] = useState(false);

  // Uses the phone's share sheet when there is one, otherwise copies the link.
  const share = async () => {
    if (busy) return; // ignore double taps while the share sheet is opening
    setBusy(true);
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: s.name, text: `${s.name}: ${s.reach}`, url: s.url });
      } else {
        await navigator.clipboard.writeText(`${s.name}: ${s.url}`);
        onToast('Link copied. Paste it to your friend.', 'ok');
      }
    } catch (err) {
      // Closing the share sheet throws AbortError: that is a choice, not a failure.
      if ((err as Error)?.name !== 'AbortError') onToast('Could not share. Use “Official page” and copy the link.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // The name is a link stretched over the whole card (CSS ::after), so tapping anywhere opens the
  // official page. The share button, beside the name, is raised above that link.
  return (
    <article className={`svc-item t-${s.type}`}>
      <div className="svc-head">
        <div className="svc-head-txt">
          <div className="svc-meta">
            <i className="svc-dot" aria-hidden="true" />
            {TYPE_LABEL[s.type]} · {COST_LABEL[s.cost]}
          </div>
          <h3 className="svc-name">
            <a className="svc-link" href={s.url} target="_blank" rel="noopener noreferrer">
              {s.name}
              <span className="sr-only"> (official page, opens in a new tab)</span>
            </a>
          </h3>
        </div>
        <button className="svc-share" onClick={share} disabled={busy} aria-label={`Share ${s.name} with a friend`}>
          <Icon name="share" />
        </button>
      </div>
      <p className="svc-who">{s.who}</p>
      <p className="svc-reach">{s.reach}</p>
      <span className="svc-go" aria-hidden="true">
        Visit official page ↗
      </span>
    </article>
  );
}

/** Slim bar first on the page. Tap it to show the 24/7 lines and their call / chat buttons. */
function UrgentHelp({ crisis }: { crisis: CrisisLine[] }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`urgent ${open ? 'open' : ''}`} aria-label="Urgent help, free and 24/7">
      <button className="urgent-bar" aria-expanded={open} aria-controls="urgent-lines" onClick={() => setOpen((o) => !o)}>
        <span className="urgent-ic">
          <Icon name="phone" />
        </span>
        <span className="urgent-txt">
          <b>Get urgent help</b>
          <small>Free, confidential, 24/7</small>
        </span>
        <span className="urgent-chev">
          <Icon name="down" />
        </span>
      </button>
      {open && (
        <div className="urgent-lines" id="urgent-lines">
          {crisis.map((c) => (
            <div className="uline" key={c.name}>
              <b>{c.name}</b>
              <small>{c.detail}</small>
              <div className="uline-acts">
                {c.actions.map((a) => (
                  <a key={a.href} href={a.href} target="_blank" rel="noopener noreferrer">
                    {a.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
          <p className="urgent-995">In danger right now? Call 995.</p>
        </div>
      )}
    </section>
  );
}

/** Bottom sheet for one filter: tap a choice to apply it and close. */
function FilterSheet(props: {
  group: (typeof FILTER_GROUPS)[number];
  value: string;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const { group, value } = props;
  return (
    <Sheet label={group.label} onClose={props.onClose}>
      <div className="fsheet-head">
        <h3>{group.label}</h3>
        <button className="text-btn" onClick={props.onClose}>
          Close
        </button>
      </div>
      <div className="opts" role="radiogroup" aria-label={group.label}>
        {group.options.map(([v, text]) => (
          <button key={v} role="radio" aria-checked={v === value} className={`opt ${v === value ? 'on' : ''}`} onClick={() => props.onPick(v)}>
            <span>{text}</span>
            {v === value && <Icon name="check" />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' });
}
