/**
 * Backdrop of a modal (a <dialog> that covers the window): macOS dims the window under a sheet
 * rather than blurring it hard. The z-index and the fade-in come on top, per use.
 */
export const MODAL_BACKDROP =
  'fixed inset-0 m-0 box-border h-screen max-h-screen w-screen max-w-screen border-none p-10 ' +
  'flex items-center justify-center text-inherit bg-[rgb(0_0_0/0.45)] ' +
  'backdrop-blur-[12px] backdrop-saturate-[140%]';

export const MODAL_BACKDROP_ANIMATED =
  `${MODAL_BACKDROP} z-100 animate-[fadeIn_var(--duration-base)_var(--ease-out)]`;

/**
 * The sheet itself: scrolls without a visible scrollbar (hidden by the engine on macOS, thin
 * and quiet elsewhere as for every other scroller). Width limit, shadow, padding and
 * animation come on top, per use.
 */
export const MODAL_SHEET =
  'relative max-h-[90vh] w-full overflow-y-auto rounded-sheet bg-sheet ' +
  '[-ms-overflow-style:none] [:root.is-macos_&]:[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const MODAL_SHEET_ANIMATED =
  `${MODAL_SHEET} [box-shadow:var(--sheet-shadow)] animate-[slideUp_var(--duration-slow)_var(--ease-out)]`;

export const MODAL_CONTENT = `${MODAL_SHEET_ANIMATED} max-w-225`;

/** Glass button over the backdrop image */
export const MODAL_CLOSE =
  'absolute top-8 right-8 z-10 bg-[rgb(0_0_0/0.35)] text-[white] [box-shadow:var(--glass-highlight)] ' +
  'backdrop-blur-[16px] backdrop-saturate-[160%] hover:[transform:rotate(90deg)]';
