const DISMISS_EVENT = 'melia:dismiss-overlay';

export const DISMISSIBLE_OVERLAY_ATTRIBUTE = 'data-dismissable-overlay';

/** Closes the open overlay, if any, so that "back" leaves it instead of the page below. */
export function dismissOverlay(): boolean {
  if (!document.querySelector(`[${DISMISSIBLE_OVERLAY_ATTRIBUTE}]`)) return false;
  window.dispatchEvent(new Event(DISMISS_EVENT));
  return true;
}

export const OVERLAY_DISMISS_EVENT = DISMISS_EVENT;
