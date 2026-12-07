import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Share of the visible height, from its top edge, a section must reach to count as the one
 * being read. The visible part starts below the scroll container's top padding (the
 * translucent top row floats over the first pixels).
 */
const READING_LINE_RATIO = 0.25;

/** Height covered at the top of the scroll container, from its `scroll-padding-top`. */
function coveredTop(root: HTMLElement): number {
  const value = Number.parseFloat(getComputedStyle(root).scrollPaddingTop);
  return Number.isFinite(value) ? value : 0;
}

function findActiveId(root: HTMLElement, ids: readonly string[]): string | null {
  const sections = ids
    .map(id => document.getElementById(id))
    .filter((el): el is HTMLElement => el !== null);
  if (sections.length === 0) return null;

  // Scrolled to the end: a short last section can never reach the reading line
  if (root.scrollTop + root.clientHeight >= root.scrollHeight - 2) {
    return sections[sections.length - 1].id;
  }

  const rootRect = root.getBoundingClientRect();
  const covered = coveredTop(root);
  const readingLine = rootRect.top + covered + (root.clientHeight - covered) * READING_LINE_RATIO;
  let active = sections[0].id;
  for (const section of sections) {
    if (section.getBoundingClientRect().top > readingLine) break;
    active = section.id;
  }
  return active;
}

/** No scroll event for this long: the jump to a pinned section is over. */
const SETTLE_DELAY_MS = 150;

/** Any of these on the scroll container means the user takes over from a pinned section. */
const TAKEOVER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

interface Pin {
  id: string;
  isSettled: boolean;
  timer: number;
}

function armSettleTimer(pin: Pin) {
  window.clearTimeout(pin.timer);
  pin.timer = window.setTimeout(() => {
    pin.isSettled = true;
  }, SETTLE_DELAY_MS);
}

/**
 * Tracks which of the given sections is currently being read inside a scroll container.
 * Listens only while `enabled`, recomputes at most once per frame and cleans up on change.
 *
 * `pin` names the section a jump is heading to: it stays active, instead of the sections
 * scrolled past on the way, until the user scrolls or acts on the container.
 */
export function useScrollSpy(
  rootRef: RefObject<HTMLElement | null>,
  ids: readonly string[],
  enabled: boolean
): { activeId: string | null; pin: (id: string) => void } {
  const [activeId, setActiveId] = useState<string | null>(null);
  const pinRef = useRef<Pin | null>(null);
  // A new array holding the same ids must not restart the listener
  const idsKey = ids.join('|');

  const unpin = useCallback(() => {
    window.clearTimeout(pinRef.current?.timer);
    pinRef.current = null;
  }, []);

  const pin = useCallback(
    (id: string) => {
      unpin();
      // The settle timer starts with the first scroll event, which may come late
      pinRef.current = { id, isSettled: false, timer: 0 };
      setActiveId(id);
    },
    [unpin]
  );

  useEffect(() => {
    const root = rootRef.current;
    const sectionIds = idsKey ? idsKey.split('|') : [];
    if (!enabled || !root || sectionIds.length === 0) {
      setActiveId(null);
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      setActiveId(pinRef.current?.id ?? findActiveId(root, sectionIds));
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };
    const onScroll = () => {
      const pinned = pinRef.current;
      if (pinned && !pinned.isSettled) {
        armSettleTimer(pinned);
        return;
      }
      unpin();
      schedule();
    };

    update();
    root.addEventListener('scroll', onScroll, { passive: true });
    TAKEOVER_EVENTS.forEach(type => root.addEventListener(type, unpin, { passive: true }));
    window.addEventListener('resize', schedule);
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      root.removeEventListener('scroll', onScroll);
      TAKEOVER_EVENTS.forEach(type => root.removeEventListener(type, unpin));
      window.removeEventListener('resize', schedule);
      unpin();
    };
  }, [rootRef, idsKey, enabled, unpin]);

  return { activeId, pin };
}
