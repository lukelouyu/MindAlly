/*
 * Opening animation, shown once each time the app is opened (about 2 seconds; a tap skips it).
 *
 *   1. Intro: the whole screen is green. The heart draws itself, the check ticks, the name fades
 *      up and a lighter green semicircle rises from the bottom (the same picture as the app icon).
 *   2. Retract: the green slides upwards and its bottom edge curves, overshoots a little and
 *      settles at exactly the size and shape of the green dome at the top of Home.
 *   3. Fade: the splash fades out over the identical real header, so there is no visible seam.
 *
 * On any screen other than Home there is no dome to land on, so the green slides away completely.
 * Find Support never shows the splash (see App.tsx): help is never delayed.
 * With "reduce motion" switched on, the splash only shows briefly and fades.
 */
import { useEffect, useRef } from 'react';

const INTRO_MS = 1300; // heart drawing and name; matches the delays in app.css
const RETRACT_MS = 800; // green slides up into the dome
const FADE_MS = 240; // splash fades over the real header
const DOME_DEPTH = 34; // px; the curve depth of .home-head-bg in app.css

/**
 * Opening animation: draws the logo, then shrinks into Home's green header.
 *
 * @param onDone Called once the animation has finished or been skipped.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<() => void>(() => {});
  // Kept in a ref so App re-rendering (for example when the identity loads) never restarts the animation.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const root = rootRef.current;
    const bg = bgRef.current;
    const logo = logoRef.current;
    if (!root || !bg || !logo) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const running: Animation[] = [];
    let timer = 0;
    let finished = false;

    const fadeOut = () => {
      if (finished) return;
      finished = true;
      root.style.pointerEvents = 'none'; // the page underneath is usable while it fades
      const fade = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' });
      running.push(fade);
      fade.onfinish = () => onDoneRef.current();
    };

    const retract = () => {
      // Where the green should stop: the bottom of Home's header, measured from the top of
      // the splash. 0 when there is no header, so the green leaves the screen entirely.
      const head = document.querySelector('.home-head');
      const top = root.getBoundingClientRect().top;
      const target = head ? Math.max(0, head.getBoundingClientRect().bottom - top) : 0;
      const depth = target ? DOME_DEPTH : 0;
      const full = root.clientHeight;

      // Height and curve change together. The curve is deepest while moving (it "swings"),
      // then the edge dips 12px past the target and springs back, like Home's pull-to-refresh.
      const curve = (px: number) => `50% ${px}px`;
      running.push(
        bg.animate(
          [
            { height: `${full}px`, borderBottomLeftRadius: curve(0), borderBottomRightRadius: curve(0) },
            { offset: 0.55, borderBottomLeftRadius: curve(110), borderBottomRightRadius: curve(110) },
            { offset: 0.8, height: `${Math.max(0, target - 12)}px`, borderBottomLeftRadius: curve(depth + 14), borderBottomRightRadius: curve(depth + 14) },
            { height: `${target}px`, borderBottomLeftRadius: curve(depth), borderBottomRightRadius: curve(depth) },
          ],
          { duration: RETRACT_MS, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' },
        ),
      );
      // The logo rides up with the green (same easing) and fades just before the edge reaches it.
      const lift = logo.animate(
        [
          { transform: 'none', opacity: 1 },
          { offset: 0.4, opacity: 1 },
          { transform: `translateY(${-full * 0.4}px) scale(.88)`, opacity: 0 },
        ],
        { duration: RETRACT_MS * 0.7, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' },
      );
      running.push(lift);
      // The lighter semicircle sinks away, so the dome is plain green like the real header.
      const rise = bg.querySelector('.splash-rise');
      if (rise) running.push(rise.animate([{ opacity: 0.45 }, { opacity: 0 }], { duration: RETRACT_MS * 0.6, fill: 'forwards' }));
      running[0].onfinish = fadeOut;
    };

    if (reduceMotion) {
      timer = window.setTimeout(fadeOut, 600);
    } else {
      timer = window.setTimeout(retract, INTRO_MS);
    }
    // A tap jumps straight to the end.
    skipRef.current = () => {
      window.clearTimeout(timer);
      fadeOut();
    };
    const revealFocusedControl = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('.screen')) {
        root.hidden = true;
        onDoneRef.current();
      }
    };
    window.addEventListener('focusin', revealFocusedControl);

    return () => {
      window.removeEventListener('focusin', revealFocusedControl);
      // StrictMode mounts twice in development: stop everything from the first run.
      window.clearTimeout(timer);
      running.forEach((a) => {
        a.onfinish = null;
        a.cancel();
      });
    };
  }, []);

  return (
    // Decorative only: screen readers go straight to the page underneath.
    <div className="splash" ref={rootRef} aria-hidden="true" onClick={() => skipRef.current()}>
      <div className="splash-bg" ref={bgRef}>
        <div className="splash-rise" />
      </div>
      <div className="splash-logo" ref={logoRef}>
        <svg className="splash-mark" width="104" height="104" viewBox="0 0 24 24" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          {/* pathLength="1" lets the CSS draw each line from 0 to 1, whatever its real length. */}
          <path className="splash-heart" pathLength={1} d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
          <path className="splash-check" pathLength={1} d="M8.6 11.4l2.1 2 4.7-4.4" />
        </svg>
        <div className="splash-name">MindAlly</div>
        <div className="splash-tag">Be a friend. Be a listener. Be a MindAlly</div>
      </div>
    </div>
  );
}
