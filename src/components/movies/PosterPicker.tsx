import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { hasPosterChoices, loadPosterChoices } from '../../services/posterChoices';
import { tmdbPosterUrl } from '../../services/tmdb';
import { DISMISSIBLE_OVERLAY_ATTRIBUTE, OVERLAY_DISMISS_EVENT } from '../../utils/overlays';
import { layoutPosterRing, type Box } from '../../utils/posterRing';

interface PosterPickerProps {
  readonly isOpen: boolean;
  readonly tmdbId: number;
  readonly title: string;
  /** Poster Radarr hands out: what "no choice" means */
  readonly originalUrl: string | null;
  /** TMDB file path of the original poster, when it is a TMDB image */
  readonly originalPath: string | null;
  /** TMDB file path of the poster the user chose, if any */
  readonly selectedPath: string | null;
  readonly hasKey: boolean;
  /** `null` goes back to the original poster */
  readonly onSelect: (path: string | null) => void;
  readonly onClose: () => void;
}

/** Id of the original poster when it is not a TMDB image */
const ORIGINAL = '__original';

const SWAP_MS = 560;
const ENTER_MS = 520;
const ENTER_STAGGER_MS = 22;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const EXIT_MS = 420;

const OUTLINE = '[outline:1px_solid_oklch(1_0_0/0.1)] outline-offset-[-1px]';
// Small posters carry no shadow of their own: theirs are drawn on one layer below all of them
const POSTER_LOOK = `rounded-md ${OUTLINE}`;
const SLOT_SHADOW = 'rounded-md [box-shadow:0_2px_8px_rgb(0_0_0/0.35)]';
// Same corners and shadow as the poster of the page, so opening and closing change nothing
const CENTER_LOOK = `rounded-[12px] [box-shadow:0_2px_6px_rgb(0_0_0/0.35),0_24px_48px_-12px_rgb(0_0_0/0.7)] ${OUTLINE}`;

const HOVER_SCALE = 1.05;
const HOVER_SHADOW = '0 14px 32px rgb(0 0 0 / 0.6)';

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface Look {
  radius: number;
  shadow: string;
  outlineWidth: number;
  outlineOffset: number;
  outlineColor: string;
}

function lookOf(element: Element): Look {
  const style = getComputedStyle(element);
  return {
    radius: parseFloat(style.borderTopLeftRadius) || 0,
    shadow: style.boxShadow,
    outlineWidth: parseFloat(style.outlineWidth) || 0,
    outlineOffset: parseFloat(style.outlineOffset) || 0,
    outlineColor: style.outlineColor,
  };
}

/**
 * Corner radius and shadow to draw while the element is scaled by (sx, sy), so they look the same
 * size on screen all along the animation instead of being stretched and then snapping back.
 */
function scaledLook(look: Look, sx: number, sy: number) {
  return {
    borderRadius: `${look.radius / sx}px / ${look.radius / sy}px`,
    boxShadow: look.shadow === 'none' ? 'none' : look.shadow.replace(/(-?\d*\.?\d+)px/g, (_, n) => `${parseFloat(n) / sx}px`),
    outlineStyle: look.outlineWidth > 0 ? 'solid' : 'none',
    outlineWidth: `${look.outlineWidth / sx}px`,
    outlineOffset: `${look.outlineOffset / sx}px`,
    outlineColor: look.outlineColor,
  };
}

function unscaledLook(look: Look) {
  return {
    borderRadius: `${look.radius}px`,
    boxShadow: look.shadow,
    outlineStyle: look.outlineWidth > 0 ? 'solid' : 'none',
    outlineWidth: `${look.outlineWidth}px`,
    outlineOffset: `${look.outlineOffset}px`,
    outlineColor: look.outlineColor,
  };
}

const placeOf = (box: Box) => ({
  left: `${box.x}px`,
  top: `${box.y}px`,
  width: `${box.width}px`,
  height: `${box.height}px`,
});

/**
 * Moves an element from where it was drawn to where it now is. Position, size and corners are
 * animated for real (no transform), so nothing is stretched. The shadow is animated only for
 * the big poster: the small ones get theirs, and their hover scale, from CSS transitions.
 */
function glideFrom(element: HTMLElement, from: Box, to: Box, fromLook?: Look, withShadow = false) {
  element.getAnimations().forEach(animation => animation.cancel());
  if (prefersReducedMotion()) return;
  const own = lookOf(element);
  const start = fromLook ?? own;
  element.animate(
    [
      {
        ...placeOf(from),
        borderRadius: `${start.radius}px`,
        ...(withShadow && { boxShadow: start.shadow }),
      },
      {
        ...placeOf(to),
        borderRadius: `${own.radius}px`,
        ...(withShadow && { boxShadow: own.shadow }),
      },
    ],
    { duration: SWAP_MS, easing: EASING }
  );
}

/** The poster of the movie's page, which the big one grows from and goes back to. */
function pageAnchor(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-poster-anchor]');
}

interface Swap {
  readonly ids: readonly string[];
  readonly from: ReadonlyMap<string, Box>;
  readonly looks: ReadonlyMap<string, Look>;
  readonly hovered: string | null;
}

/**
 * The poster in use big in the middle of the content area, every other poster of the film
 * smaller around it; the content is only dimmed, there is no panel. The small posters fly out
 * from the centre when the picker opens. A click on a small poster swaps it with the big one:
 * both slide from where they are drawn to the other's place and the rest does not move. Each
 * poster is one element that stays mounted, moved with a transform only. Escape or a click on
 * the dimmed area closes.
 */
export function PosterPicker({
  isOpen,
  tmdbId,
  title,
  originalUrl,
  originalPath,
  selectedPath,
  hasKey,
  onSelect,
  onClose,
}: Readonly<PosterPickerProps>) {
  const originalId = originalPath ?? ORIGINAL;
  const [centerId, setCenterId] = useState(selectedPath ?? originalId);
  // Small posters, one per slot: a swap changes one entry and nothing else
  const [ring, setRing] = useState<string[] | null>(null);
  // Every poster in a fixed order: React never moves their elements while they glide
  const [allIds, setAllIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [highRes, setHighRes] = useState<ReadonlySet<string>>(new Set());
  const [movingIds, setMovingIds] = useState<readonly string[]>([]);
  const [swap, setSwap] = useState<Swap | null>(null);
  const [entranceKey, setEntranceKey] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);
  const shadowsRef = useRef<HTMLDivElement | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  const requested = useRef(new Set<string>());
  const isClosing = useRef(false);

  const measure = useCallback((node: HTMLDivElement | null) => {
    overlayRef.current = node;
    if (node) setArea({ width: node.clientWidth, height: node.clientHeight });
  }, []);

  const relativeBox = (element: Element): Box | null => {
    const overlay = overlayRef.current;
    if (!overlay) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const origin = overlay.getBoundingClientRect();
    return { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height };
  };

  /** Closing: the big poster goes back to its place on the page, the others retract behind it. */
  const requestClose = () => {
    if (isClosing.current) return;
    isClosing.current = true;
    const overlay = overlayRef.current;
    const centerElement = tiles.current.get(centerId);
    const anchor = pageAnchor();
    if (!overlay || !centerElement || prefersReducedMotion()) {
      onClose();
      return;
    }
    const keep = { duration: EXIT_MS, easing: EASING, fill: 'forwards' } as const;
    const animations: Animation[] = [];
    const target = anchor ? relativeBox(anchor) : null;
    const { center } = layout;
    if (target && anchor) {
      const own = lookOf(centerElement);
      const end = lookOf(anchor);
      animations.push(
        centerElement.animate(
          [
            { ...placeOf(center), borderRadius: `${own.radius}px`, boxShadow: own.shadow },
            { ...placeOf(target), borderRadius: `${end.radius}px`, boxShadow: end.shadow },
          ],
          keep
        )
      );
    } else {
      animations.push(centerElement.animate([{ opacity: 1 }, { opacity: 0 }], keep));
    }
    ring?.forEach(id => {
      const element = tiles.current.get(id);
      if (!element) return;
      element.getAnimations().forEach(animation => animation.cancel());
      animations.push(element.animate([{ opacity: 1 }, { opacity: 0 }], keep));
    });
    const backdrop = overlay.firstElementChild;
    if (backdrop) animations.push(backdrop.animate([{ opacity: 1 }, { opacity: 0 }], keep));
    shadowsRef.current?.getAnimations().forEach(animation => animation.cancel());
    if (shadowsRef.current) animations.push(shadowsRef.current.animate([{ opacity: 1 }, { opacity: 0 }], keep));
    void Promise.allSettled(animations.map(animation => animation.finished)).then(onClose);
  };

  useEffect(() => {
    const node = overlayRef.current;
    if (!isOpen || !node) return;
    const observer = new ResizeObserver(() => setArea({ width: node.clientWidth, height: node.clientHeight }));
    observer.observe(node);
    return () => observer.disconnect();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    isClosing.current = false;
    setCenterId(selectedPath ?? originalId);
    setRing(null);
    setAllIds([]);
    setError(null);
    setSwap(null);
    setSettled(false);
    if (!hasKey) return;
    let cancelled = false;
    const openedAt = performance.now();
    (async () => {
      // The heavy work must not run while the big poster glides in
      if (!hasPosterChoices(tmdbId)) await new Promise(resolve => setTimeout(resolve, SWAP_MS));
      const ids = [...(await loadPosterChoices(tmdbId))];
      const wait = SWAP_MS - (performance.now() - openedAt);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      // The original poster is always reachable, even when a similar one stood in for it
      if (!ids.includes(originalId)) ids.push(originalId);
      if (cancelled || isClosing.current) return;
      const start = selectedPath ?? originalId;
      setRing(ids.filter(id => id !== start));
      setAllIds([start, ...ids.filter(id => id !== start)]);
      setEntranceKey(key => key + 1);
    })().catch((e: unknown) => {
      if (!cancelled) setError(typeof e === 'string' ? e : 'Impossible de charger les affiches.');
    });
    return () => {
      cancelled = true;
    };
    // The poster in use is read once, when the picker opens
  }, [isOpen, hasKey, tmdbId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OVERLAY_DISMISS_EVENT, requestClose);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OVERLAY_DISMISS_EVENT, requestClose);
    };
  });

  const layout = useMemo(
    () => layoutPosterRing(ring?.length ?? 0, area.width, area.height),
    [ring?.length, area.width, area.height]
  );
  const latest = useRef({ ring, layout });
  latest.current = { ring, layout };

  /** Index of the small poster under a screen point, from the layout rather than from the DOM. */
  const slotAt = (x: number, y: number): number => {
    const overlay = overlayRef.current;
    if (!overlay) return -1;
    const origin = overlay.getBoundingClientRect();
    const px = x - origin.left;
    const py = y - origin.top;
    const { ring: current, layout: currentLayout } = latest.current;
    return currentLayout.slots
      .slice(0, current?.length ?? 0)
      .findIndex(slot => px >= slot.x && px <= slot.x + slot.width && py >= slot.y && py <= slot.y + slot.height);
  };

  const urlOf = (id: string, size: 'w342' | 'w500') => (id === ORIGINAL ? originalUrl : tmdbPosterUrl(id, size));

  /** Loads and decodes the sharp version ahead of time, so showing it later makes no jump. */
  const preload = (id: string) => {
    const url = urlOf(id, 'w500');
    if (!url || requested.current.has(id)) return;
    requested.current.add(id);
    const image = new Image();
    image.src = url;
    void image
      .decode()
      .then(() => setHighRes(current => new Set(current).add(id)))
      .catch(() => requested.current.delete(id));
  };

  useEffect(() => {
    if (isOpen) preload(centerId);
  }, [isOpen, centerId]);

  const boxOf = (id: string): Box | null => {
    if (id === centerId) return layout.center;
    const index = ring?.indexOf(id) ?? -1;
    return index >= 0 ? (layout.slots[index] ?? null) : null;
  };

  const drawnBox = (id: string): Box | null => {
    const element = tiles.current.get(id);
    return element ? relativeBox(element) : null;
  };

  const choose = (slot: number, x: number, y: number) => {
    const picked = ring?.[slot];
    if (!ring || picked === undefined) return;
    const from = new Map<string, Box>();
    const looks = new Map<string, Look>();
    for (const id of [picked, centerId]) {
      const box = drawnBox(id);
      const element = tiles.current.get(id);
      if (box) from.set(id, box);
      if (element) looks.set(id, lookOf(element));
    }
    const nextRing = ring.map((id, i) => (i === slot ? centerId : id));
    // A poster landing under a still cursor arrives already hovered
    pointer.current = { x, y };
    const under = slotAt(x, y);
    const hovered = under >= 0 ? (nextRing[under] ?? null) : null;
    setSwap({ ids: [picked, centerId], from, looks, hovered });
    setHoveredId(hovered);
    setMovingIds([picked, centerId]);
    setRing(nextRing);
    setCenterId(picked);
    onSelect(picked === originalId ? null : picked);
  };

  // The page's poster stays out of sight while the big one stands in for it
  useLayoutEffect(() => {
    if (!isOpen) return;
    const anchor = pageAnchor();
    if (anchor) anchor.style.visibility = 'hidden';
    return () => {
      if (anchor) anchor.style.visibility = '';
    };
  }, [isOpen]);

  // Opening: the big poster grows from the page's poster to the middle of the area
  const hasArea = area.width > 0;
  useLayoutEffect(() => {
    if (!isOpen || !hasArea) return;
    const element = tiles.current.get(centerId);
    const anchor = pageAnchor();
    const from = anchor ? relativeBox(anchor) : null;
    if (element && from && anchor) glideFrom(element, from, layout.center, lookOf(anchor));
    // Only when the picker opens
  }, [isOpen, hasArea]);

  // Before the browser paints the new places: draw each poster at its old place, then slide it
  useLayoutEffect(() => {
    if (!swap) return;
    const animations: Animation[] = [];
    for (const id of swap.ids) {
      const element = tiles.current.get(id);
      const from = swap.from.get(id);
      const to = boxOf(id);
      if (element && from && to) glideFrom(element, from, to, swap.looks.get(id), id === centerId);
      animations.push(...(element?.getAnimations() ?? []));
    }
    setSwap(null);
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      setMovingIds([]);
      const point = pointer.current;
      const index = point ? slotAt(point.x, point.y) : -1;
      setHoveredId(index >= 0 ? (latest.current.ring?.[index] ?? null) : null);
    });
  }, [swap]);

  // The small posters fly out from behind the big one, one after the other
  useLayoutEffect(() => {
    if (!entranceKey || !ring || isClosing.current || prefersReducedMotion()) return;
    const { center, slots } = layout;
    const timer = setTimeout(() => !isClosing.current && setSettled(true), ENTER_MS + ring.length * ENTER_STAGGER_MS);
    ring.forEach((id, index) => {
      const element = tiles.current.get(id);
      const slot = slots[index];
      if (!element || !slot) return;
      const dx = center.x + center.width / 2 - (slot.x + slot.width / 2);
      const dy = center.y + center.height / 2 - (slot.y + slot.height / 2);
      element.animate(
        [
          { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.5)`, ...scaledLook(lookOf(element), 0.5, 0.5) },
          { opacity: 1, transform: 'translate(0, 0) scale(1)', ...unscaledLook(lookOf(element)) },
        ],
        { duration: ENTER_MS, delay: index * ENTER_STAGGER_MS, easing: EASING, fill: 'backwards' }
      );
    });
    return () => clearTimeout(timer);
  }, [entranceKey]);

  if (!isOpen) return null;

  const host = document.querySelector('.melia-app') ?? document.body;

  let status: string | null = null;
  if (!hasKey) status = 'Ajoutez une clé API TMDB dans les réglages pour choisir une affiche.';
  else if (error) status = error;

  const tileStyle = (id: string): CSSProperties => {
    const box = boxOf(id);
    if (!box) return { display: 'none' };
    const hovered = id === hoveredId && id !== centerId;
    return {
      ...(hovered ? { scale: HOVER_SCALE, boxShadow: HOVER_SHADOW } : null),
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      zIndex: movingIds.includes(id) ? 30 : id === centerId ? 20 : id === hoveredId ? 15 : 10,
    };
  };

  return createPortal(
    <div
      ref={measure}
      role="dialog"
      aria-modal="true"
      {...{ [DISMISSIBLE_OVERLAY_ATTRIBUTE]: '' }}
      aria-label={`Affiche de ${title}`}
      className="absolute top-(--titlebar-height) right-0 bottom-0 left-(--sidebar-docked-width) z-40 overflow-hidden"
      onClick={requestClose}
      onPointerMove={event => {
        pointer.current = { x: event.clientX, y: event.clientY };
        if (movingIds.length > 0) {
          const index = slotAt(event.clientX, event.clientY);
          setHoveredId(index >= 0 ? (ring?.[index] ?? null) : null);
        }
      }}
    >
      {/* Only this layer fades: the posters above it keep their full colour while closing */}
      <div className="pointer-events-none absolute inset-0 bg-[rgb(0_0_0/0.78)] animate-[fadeIn_var(--duration-base)_var(--ease-out)]" />

      <div ref={shadowsRef} className="pointer-events-none absolute inset-0 z-5" aria-hidden>
        {ring?.map((id, index) => {
          const slot = layout.slots[index];
          if (!slot) return null;
          return (
            <div
              key={id}
              className={`absolute transition-opacity duration-200 ${SLOT_SHADOW}`}
              style={{
                left: slot.x,
                top: slot.y,
                width: slot.width,
                height: slot.height,
                opacity: settled && !movingIds.includes(id) ? 1 : 0,
              }}
            />
          );
        })}
      </div>

      {(allIds.length > 0 ? allIds : [centerId]).map(id => {
        const isCenter = id === centerId;
        const src = urlOf(id, highRes.has(id) ? 'w500' : 'w342');
        if (!src) return null;
        return (
          <button
            key={id}
            ref={node => {
              if (node) tiles.current.set(id, node);
              else tiles.current.delete(id);
            }}
            type="button"
            tabIndex={isCenter ? -1 : 0}
            aria-label={isCenter ? title : 'Choisir cette affiche'}
            aria-current={isCenter || undefined}
            className={`absolute block overflow-hidden bg-surface-1 p-0 [border:none] ${isCenter ? CENTER_LOOK : POSTER_LOOK} ${
              isCenter
                ? 'cursor-default'
                : 'transition-[scale,box-shadow] duration-200 focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-2'
            }`}
            style={tileStyle(id)}
            onPointerEnter={() => {
              if (isCenter) return;
              preload(id);
              if (movingIds.length === 0) setHoveredId(id);
            }}
            onPointerLeave={() => {
              if (movingIds.length === 0) setHoveredId(current => (current === id ? null : current));
            }}
            onFocus={() => !isCenter && preload(id)}
            onClick={event => {
              event.stopPropagation();
              if (isCenter) requestClose();
              else choose(ring?.indexOf(id) ?? -1, event.clientX, event.clientY);
            }}
          >
            <img src={src} alt="" draggable={false} decoding="async" className="block size-full select-none object-cover" />
          </button>
        );
      })}

      {status && (
        <p
          className="absolute m-0 text-center text-fg-secondary"
          style={{ left: 0, right: 0, top: layout.center.y + layout.center.height + 24 }}
        >
          {status}
        </p>
      )}
    </div>,
    host
  );
}
