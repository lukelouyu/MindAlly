/*
 * The living green header on Home:
 *   - Pull down at the top of the page: the green dome stretches (with resistance), a ring fills,
 *     and letting go past the mark refreshes the data, shows "Updated", then springs back.
 *   - Scroll down: the curve flattens and the greeting fades into a slim green top bar.
 *
 * Every frame only updates a few CSS variables on the Home view (--pull, --p, --prog), and the
 * CSS turns them into GPU transforms. React re-renders only when the label changes
 * ("Pull to refresh" -> "Release to refresh" -> ...), never on each finger movement.
 */
import { useEffect, useRef, useState } from 'react';

/** Stage of a pull-to-refresh gesture. */
export type PullStatus = 'idle' | 'pull' | 'release' | 'refreshing' | 'done' | 'failed';

const MAX_PULL = 150; // the dome never stretches further than this (px)
const STRETCH = 200; // resistance: a longer finger movement gives less and less extra stretch
const THRESHOLD = 70; // stretch needed to refresh (px, after resistance)
const HOLD = 64; // how far the dome stays open while refreshing
const MIN_SPIN_MS = 700; // keep "Refreshing…" up long enough to read, even on a fast network
const DONE_MS = 900; // how long "Updated" stays before springing back
const SETTLE_MS = 650; // matches the spring transition in app.css

/**
 * React hook for Home's living header: shrinks it on scroll and runs pull to refresh.
 *
 * @param onRefresh Called when the learner pulls far enough and lets go.
 * @returns Refs to attach and the current pull state.
 */
export function useHomeHeader(onRefresh: () => Promise<unknown>) {
  const viewRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<PullStatus>('idle');
  const statusRef = useRef(status);
  statusRef.current = status;
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  useEffect(() => {
    const view = viewRef.current;
    const scroller = scrollRef.current;
    const head = headRef.current;
    const bar = barRef.current;
    if (!view || !scroller || !head || !bar) return;

    let alive = true;
    let range = 1; // how far the page scrolls before the header has become the slim bar
    let frame = 0;
    let pull = 0;
    let startY: number | null = null;
    let dragging = false;
    let settleTimer = 0;
    const timers = new Set<number>();
    const later = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(() => {
          timers.delete(id);
          resolve();
        }, ms);
        timers.add(id);
      });
    const setVar = (name: string, value: number) => view.style.setProperty(name, String(value));
    const show = (next: PullStatus) => {
      if (alive && statusRef.current !== next) {
        statusRef.current = next;
        setStatus(next);
      }
    };

    // ---- Scroll: flatten the curve and hand over to the slim bar ----
    const measure = () => {
      range = Math.max(1, head.offsetHeight - bar.offsetHeight);
      setVar('--hh', head.offsetHeight);
      setVar('--r', range);
      onScroll();
    };
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setVar('--p', Math.min(1, Math.max(0, scroller!.scrollTop / range)));
      });
    }

    // ---- Pull: stretch, release, refresh, spring back ----
    const setPull = (value: number, mode: 'drag' | 'spring') => {
      pull = value;
      window.clearTimeout(settleTimer);
      view.classList.add('ptr-active');
      view.classList.toggle('ptr-drag', mode === 'drag');
      setVar('--pull', value);
      setVar('--prog', Math.min(1, value / THRESHOLD));
      if (value === 0 && mode === 'spring') {
        // Once the spring has settled, drop the transform from the page content entirely, so the
        // bottom sheets inside it position against the screen again.
        settleTimer = window.setTimeout(() => view.classList.remove('ptr-active'), SETTLE_MS);
      }
    };
    const canStart = () => statusRef.current === 'idle' && scroller.scrollTop <= 0;
    const move = (y: number) => {
      if (startY === null) return false;
      const distance = y - startY;
      if (distance <= 0) {
        if (dragging) setPull(0, 'drag');
        return false;
      }
      dragging = true;
      const stretched = MAX_PULL * (1 - Math.exp(-distance / STRETCH)); // resistance
      setPull(stretched, 'drag');
      show(stretched >= THRESHOLD ? 'release' : 'pull');
      return true;
    };
    const end = () => {
      const wasDragging = dragging;
      startY = null;
      dragging = false;
      if (!wasDragging) return;
      if (pull >= THRESHOLD) void refresh();
      else {
        setPull(0, 'spring');
        show('idle');
      }
    };
    const refresh = async () => {
      show('refreshing');
      setPull(HOLD, 'spring');
      const started = Date.now();
      let result: PullStatus = 'done';
      try {
        await refreshRef.current();
      } catch {
        result = 'failed';
      }
      await later(Math.max(0, MIN_SPIN_MS - (Date.now() - started)));
      if (!alive) return;
      show(result);
      await later(DONE_MS);
      if (!alive) return;
      setPull(0, 'spring');
      await later(SETTLE_MS);
      show('idle');
    };

    // Touch: anywhere on the page, but only while it is scrolled to the very top.
    const onTouchStart = (e: TouchEvent) => {
      startY = e.touches.length === 1 && canStart() ? e.touches[0].clientY : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (startY === null) return;
      if (scroller.scrollTop > 0) {
        startY = null; // the page is scrolling normally: not a pull
        return;
      }
      if (move(e.touches[0].clientY) && e.cancelable) e.preventDefault(); // we own this gesture
    };
    // Mouse (laptop demo): drag down anywhere on the page while it is at the top. A press that
    // moves less than a few pixels is still an ordinary click; once it becomes a drag, text
    // selection is switched off and the click that would follow the release is swallowed.
    const MOUSE_SLOP = 6;
    const swallowClick = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !canStart()) return;
      const downY = e.clientY;
      let pulling = false;
      const onMove = (ev: PointerEvent) => {
        if (!pulling) {
          if (ev.clientY - downY < MOUSE_SLOP) return;
          pulling = true;
          startY = downY;
          view.classList.add('ptr-mouse');
          window.getSelection()?.removeAllRanges();
        }
        ev.preventDefault();
        move(ev.clientY);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        view.classList.remove('ptr-mouse');
        if (!pulling) return;
        scroller.addEventListener('click', swallowClick, { capture: true, once: true });
        window.setTimeout(() => scroller.removeEventListener('click', swallowClick, { capture: true }), 0);
        end();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    const resize = new ResizeObserver(measure);
    resize.observe(head);
    resize.observe(scroller);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', end);
    scroller.addEventListener('touchcancel', end);
    scroller.addEventListener('pointerdown', onPointerDown);
    measure();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      timers.forEach((id) => window.clearTimeout(id));
      resize.disconnect();
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', end);
      scroller.removeEventListener('touchcancel', end);
      scroller.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return { viewRef, scrollRef, headRef, barRef, status };
}

/** Text under the ring for each step of the pull. */
export const PULL_TEXT: Record<PullStatus, string> = {
  idle: '',
  pull: 'Pull to refresh',
  release: 'Release to refresh',
  refreshing: 'Refreshing…',
  done: 'Updated',
  failed: 'Couldn’t update. Try again soon.',
};
