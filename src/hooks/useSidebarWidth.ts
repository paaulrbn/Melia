import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { STORAGE_KEYS } from '../utils/constants';
import {
  clampSidebarWidth,
  parseStoredSidebarWidth,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_KEY_STEP,
  SIDEBAR_KEY_STEP_LARGE,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from '../utils/sidebarWidth';

const APP_SELECTOR = '.melia-app';
const RESIZING_CLASS = 'is-resizing-sidebar';

function readStoredWidth(): number {
  try {
    return parseStoredSidebarWidth(localStorage.getItem(STORAGE_KEYS.SIDEBAR_WIDTH));
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}

function storeWidth(width: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SIDEBAR_WIDTH, String(width));
  } catch {
    // Storage unavailable: the width lasts for this session
  }
}

/** Writes the width on the shell: the sidebar, the grid and the top row all read it. */
function applyWidth(width: number): void {
  document.querySelector<HTMLElement>(APP_SELECTOR)?.style.setProperty('--sidebar-width', `${width}px`);
}

/**
 * Width of the docked sidebar, set by dragging its trailing edge (or with the arrow keys on
 * it), remembered between launches. A double click goes back to the default width. While
 * the edge is dragged, the width is written straight on the shell, frame by frame, without
 * a React render; it is kept once the pointer is released.
 */
export function useSidebarWidth() {
  const [width, setWidth] = useState(readStoredWidth);
  const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null);

  useLayoutEffect(() => {
    applyWidth(width);
  }, [width]);

  const commit = useCallback((next: number) => {
    const clamped = clampSidebarWidth(next);
    applyWidth(clamped);
    setWidth(clamped);
    storeWidth(clamped);
  }, []);

  const endDrag = useCallback(() => {
    const current = drag.current;
    drag.current = null;
    document.querySelector(APP_SELECTOR)?.classList.remove(RESIZING_CLASS);
    if (current) commit(current.width);
  }, [commit]);

  useEffect(() => endDrag, [endDrag]);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { startX: event.clientX, startWidth: width, width };
      document.querySelector(APP_SELECTOR)?.classList.add(RESIZING_CLASS);
    },
    [width]
  );

  const onPointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current) return;
    current.width = clampSidebarWidth(current.startWidth + event.clientX - current.startX);
    applyWidth(current.width);
  }, []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const step = event.shiftKey ? SIDEBAR_KEY_STEP_LARGE : SIDEBAR_KEY_STEP;
      let next: number | null = null;
      if (event.key === 'ArrowLeft') next = width - step;
      else if (event.key === 'ArrowRight') next = width + step;
      else if (event.key === 'Home') next = SIDEBAR_MIN_WIDTH;
      else if (event.key === 'End') next = SIDEBAR_MAX_WIDTH;
      if (next === null) return;
      event.preventDefault();
      commit(next);
    },
    [width, commit]
  );

  const reset = useCallback(() => commit(SIDEBAR_DEFAULT_WIDTH), [commit]);

  return {
    width,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onKeyDown,
      onDoubleClick: reset,
    },
  };
}
