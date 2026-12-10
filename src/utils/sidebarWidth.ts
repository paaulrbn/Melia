/** Width of the sidebar the user can drag it to, in px. */
/** Narrowest width that still fits the traffic lights, the logo, the name and the toggle. */
export const SIDEBAR_MIN_WIDTH = 240;
export const SIDEBAR_MAX_WIDTH = 360;
export const SIDEBAR_DEFAULT_WIDTH = 240;
/** One press of an arrow key on the resize handle; with Shift, a bigger step. */
export const SIDEBAR_KEY_STEP = 8;
export const SIDEBAR_KEY_STEP_LARGE = 40;

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_DEFAULT_WIDTH;
  return Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));
}

/** Stored width, or the default when there is none or it cannot be read. */
export function parseStoredSidebarWidth(raw: string | null): number {
  if (raw === null) return SIDEBAR_DEFAULT_WIDTH;
  return clampSidebarWidth(Number.parseFloat(raw));
}
