/*
 * Settings: how much live practice is left, laid out like a plan-limits panel. Two bars, one
 * for all sessions in the rolling window (5 per 5 hours) and one for Friend Mode (2 of those 5).
 * Each bar shows what is LEFT, so a full bar means "plenty to use". The reset line counts down
 * to when the oldest session leaves the window and a slot frees up (resetsAt from /api/me).
 */
import { useEffect, useState } from 'react';
import type { SessionAllowance } from '../../../server/src/protocol.ts';

/** "4 hours 12 minutes left", "1 hour left", "35 minutes left" or "less than a minute left". */
function timeLeft(iso: string, now: number): string {
  const minutes = Math.ceil((Date.parse(iso) - now) / 60_000);
  if (minutes < 1) return 'less than a minute left';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  return [h && part(h, 'hour'), m && part(m, 'minute')].filter(Boolean).join(' ') + ' left';
}

function LimitBar({ title, used, limit, reset }: { title: string; used: number; limit: number; reset: string }) {
  const left = Math.max(0, limit - used);
  const pct = limit ? Math.round((left / limit) * 100) : 0;
  return (
    <div className="limit-row">
      <div className="limit-top">
        <b>{title}</b>
        <span className="limit-count">
          {left} of {limit} left
        </span>
      </div>
      <div className="limit-sub">
        <span>{reset}</span>
        <span>{pct}% left</span>
      </div>
      <div className={`limit-bar${left === 0 ? ' empty' : ''}`} role="progressbar" aria-label={`${title}: ${left} of ${limit} left`} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={left}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Settings card: sessions left under each practice limit, with a live reset countdown. */
export function PracticeLimits({ sessions }: { sessions?: SessionAllowance }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000); // keep the countdown current
    return () => window.clearInterval(timer);
  }, []);
  if (!sessions) return null;

  // Each bar counts down to when its own oldest session frees a slot.
  const resetLine = (at: string | null, first: string) =>
    at && Date.parse(at) > now ? `Resets: ${timeLeft(at, now)}` : `Resets: ${sessions.windowHours} hours after your first ${first}`;

  return (
    <section aria-labelledby="set-limits">
      <div className="label" id="set-limits">Practice limits</div>
      <p className="limit-intro">
        Live sessions you can start in any {sessions.windowHours} hours. Each one frees up {sessions.windowHours} hours after it started.
      </p>
      {sessions.limitsOff ? (
        <div className="limit-card">
          <p className="limit-off">Limits are off on this test server.</p>
        </div>
      ) : (
        <div className="limit-card">
          <LimitBar title={`${sessions.windowHours}-hour limit`} used={sessions.used} limit={sessions.limit} reset={resetLine(sessions.resetsAt, 'session')} />
          <LimitBar title="Friend Mode" used={sessions.friendUsed} limit={sessions.friendLimit} reset={resetLine(sessions.friendResetsAt, 'Friend Mode session')} />
        </div>
      )}
    </section>
  );
}
