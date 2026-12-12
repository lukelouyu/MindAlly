/*
 * Building blocks shared by many screens. Each one mirrors a helper in the prototype
 * (prototype/app.js, "shared fragments") and uses the same CSS classes.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons.tsx';

/** Back button and title. prototype: topbar(title, right) */
export function TopBar({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return (
    <div className="topbar">
      <button className="icon-btn" onClick={onBack} aria-label="Back">
        <Icon name="back" />
      </button>
      <h2>{title}</h2>
      {right}
    </div>
  );
}

/** Green info strip with a lock. prototype: note(text) */
export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="note">
      <Icon name="lock" />
      <span>{children}</span>
    </div>
  );
}

/**
 * The row at the bottom of practice screens: red Decline (during a session only), Report and
 * Find Support. prototype: links(withDecline). Handlers are optional until those features exist.
 */
export function BottomLinks(props: { onDecline?: () => void; onReport?: () => void; onSupport: () => void }) {
  return (
    <div className="links">
      {props.onDecline && (
        <button className="decline" onClick={props.onDecline}>
          <Icon name="x" /> Decline
        </button>
      )}
      {props.onReport && (
        <button onClick={props.onReport}>
          <Icon name="flag" /> Report
        </button>
      )}
      <button onClick={props.onSupport}>
        <Icon name="buoy" /> Find Support
      </button>
    </div>
  );
}

/**
 * Bottom sheet over the current screen. prototype: sheet(side, html, locked)
 * Tapping the dimmed backdrop or pressing Escape closes it, unless `locked` (used later for the
 * crisis pause, where the learner must choose an option).
 */
export function Sheet(props: { label: string; onClose: () => void; locked?: boolean; children: ReactNode }) {
  const { label, locked = false, children } = props;
  const sheetRef = useRef<HTMLDivElement>(null);
  // Keep the latest onClose in a ref, so the key listener below is added once, not every render.
  const onCloseRef = useRef(props.onClose);
  onCloseRef.current = props.onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const sheet = sheetRef.current;
    if (!sheet) return;
    // Keep background controls out of both sequential focus and the accessibility tree.
    const background: HTMLElement[] = [];
    for (let node: HTMLElement = sheet.parentElement!; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          background.push(sibling);
        }
      }
    }
    const focusables = () =>
      Array.from(sheet.querySelectorAll<HTMLElement>('button, a[href], textarea, input, select, summary, [tabindex]'))
        .filter((item) => !item.matches(':disabled') && item.tabIndex >= 0 && item.getClientRects().length > 0);
    (focusables()[0] ?? sheet).focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onCloseRef.current();
      if (e.key !== 'Tab') return;
      // Keep Tab inside the sheet while it is open.
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        sheet.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = items.findIndex((item) => item === document.activeElement);
      if (current === -1) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      for (const sibling of background) sibling.inert = false;
      opener?.focus?.(); // give focus back to whatever opened the sheet
    };
  }, [locked]);

  return (
    <div className="sheet-wrap">
      <div className="overlay" onClick={locked ? undefined : () => onCloseRef.current()} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={sheetRef}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}

/**
 * A row that scrolls sideways: swipe it, or tap the round green arrow buttons. Each arrow shows
 * only while there is more to see in its direction, so it never covers the first or last item.
 * The edge that still has more content fades out, so a half-visible item looks intentional.
 * When `resetKey` changes (e.g. a new topic is picked) the row jumps back to the start.
 */
export function ScrollRow(props: {
  label: string;
  className?: string;
  resetKey?: string;
  arrows?: boolean; // false: swipe only, no arrow buttons (e.g. the topic pills)
  children: ReactNode;
}) {
  const { label, className = '', resetKey, arrows = true, children } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    // Only update when something changed, so scrolling doesn't re-render on every frame.
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  useLayoutEffect(() => {
    trackRef.current?.scrollTo({ left: 0 });
    measure();
  }, [resetKey, measure]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const observer = new ResizeObserver(measure); // re-check when the screen or the content changes size
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const page = (direction: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: smooth ? 'smooth' : 'auto' });
  };

  const fades = `${more.left ? 'fade-l' : ''} ${more.right ? 'fade-r' : ''}`;
  return (
    <div className={`hscroll ${fades} ${className}`}>
      <div className="hscroll-track" ref={trackRef} onScroll={measure}>
        {children}
      </div>
      {/* Kept out of the Tab order because they disappear at the ends (focus would be lost);
          keyboard users Tab through the items instead, which scrolls each one into view. */}
      {arrows && more.left && (
        <button className="hscroll-arrow prev" tabIndex={-1} aria-label={`Previous ${label}`} onClick={() => page(-1)}>
          <Icon name="prev" />
        </button>
      )}
      {arrows && more.right && (
        <button className="hscroll-arrow next" tabIndex={-1} aria-label={`More ${label}`} onClick={() => page(1)}>
          <Icon name="next" />
        </button>
      )}
    </div>
  );
}

/** A short message at the bottom of the screen that disappears by itself after a few seconds. */
export interface ToastMessage {
  id: number; // changes every time, so the same text shown twice still restarts the timer
  text: string;
  kind: 'ok' | 'error';
}

/** A short message at the bottom of the screen that hides itself, then calls `onDone`. */
export function Toast({ toast, onDone }: { toast: ToastMessage | null; onDone: () => void }) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => onDoneRef.current(), 2600);
    return () => window.clearTimeout(timer); // no stray timer if the screen closes first
  }, [toast]);

  // The live region is always present, so screen readers announce each new message.
  return (
    <div role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className={`toast ${toast.kind === 'error' ? 'error' : ''}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
