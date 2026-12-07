/*
 * Sheet "Nouveautés de Melia": a fixed header and footer around a scrolling body. It opens with
 * a scale and a fade (250 ms in, 150 ms out, from 0.96); the state comes from data-state
 * (entering, open, closing).
 *
 * Concentric corners: sheet radius 32 = button radius 16 + inset 16 (edge to button). The close
 * button and "Continuer" share the same 32 px height and are capsules. The text margin is 32 px
 * (24 px on a narrow window).
 */

/** Length of the closing transition below (duration-(--duration-quick)), in ms */
export const CLOSE_MS = 150;

export const BACKDROP =
  'fixed inset-0 z-100 box-border flex items-center justify-center p-8 max-[640px]:p-4 ' +
  'bg-[rgb(0_0_0/0.45)] backdrop-blur-[12px] backdrop-saturate-[140%] overscroll-contain opacity-0 ' +
  'transition-[opacity] duration-250 ease-smooth-out ' +
  'data-[state=open]:opacity-100 data-[state=closing]:duration-(--duration-quick)';

export const SHEET =
  'box-border flex w-[min(560px,100%)] max-h-[min(80vh,760px)] flex-col overflow-hidden rounded-[32px] bg-sheet ' +
  'text-fg [box-shadow:var(--sheet-shadow),var(--glass-highlight)] origin-center [transform:scale(0.96)] opacity-0 ' +
  'transition-[transform,opacity] duration-250 ease-smooth-out ' +
  'data-[state=open]:[transform:scale(1)] data-[state=open]:opacity-100 ' +
  'data-[state=closing]:pointer-events-none data-[state=closing]:duration-(--duration-quick) ' +
  'motion-reduce:[transform:none] motion-reduce:data-[state=closing]:[transform:none]';

// Header and footer stay put; a hairline shows only once text scrolls under them
const HAIRLINE_AFTER =
  'after:absolute after:inset-x-0 after:h-px after:bg-[rgb(255_255_255/0.08)] after:opacity-0 ' +
  "after:transition-[opacity] after:duration-(--duration-quick) after:ease-out after:content-[''] " +
  'data-[scrolled=true]:after:opacity-100';

const HAIRLINE_BEFORE =
  'before:absolute before:inset-x-0 before:h-px before:bg-[rgb(255_255_255/0.08)] before:opacity-0 ' +
  "before:transition-[opacity] before:duration-(--duration-quick) before:ease-out before:content-[''] " +
  'data-[scrolled=true]:before:opacity-100';

// The button sits 16 px from the top and the right edge (concentric), the text 32 px from the left
export const HEADER = `relative flex shrink-0 items-start justify-between gap-4 p-4 pl-8 max-[640px]:pl-6 ${HAIRLINE_AFTER} after:bottom-0`;

// First line of the title centred on the close button
export const HEADING =
  'flex min-w-0 flex-col gap-1 pt-[calc((32px_-_1.15_*_var(--text-xl))_/_2)]';

export const TITLE =
  'm-0 font-heading text-xl leading-[1.15] font-bold tracking-[-0.02em] text-balance text-fg';

export const META = 'm-0 font-body text-xs leading-[1.4] text-fg-tertiary tabular-nums';

// Only the body scrolls. Native overlay scrollbars on macOS are styled by the engine; the other
// platforms keep the app-wide thin scrollbar.
export const BODY =
  'flex min-h-0 flex-auto flex-col gap-6 overflow-y-auto overscroll-contain px-8 pt-2 pb-6 max-[640px]:px-6 ' +
  '[scrollbar-width:thin] [:root.is-macos_&]:[scrollbar-color:rgb(255_255_255/0.14)_transparent] ' +
  '[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-[3px] ' +
  '[&::-webkit-scrollbar-thumb]:bg-[rgb(255_255_255/0.14)]';

export const GROUP = 'flex max-w-[64ch] flex-col gap-2';

export const GROUP_TITLE_CURRENT =
  'm-0 font-heading text-sm leading-[1.3] font-semibold tracking-[-0.005em] text-fg';
export const GROUP_TITLE_OLDER =
  'm-0 font-heading text-xs leading-[1.3] font-semibold tracking-[-0.005em] text-fg-secondary';

export const LIST = 'm-0 flex list-none flex-col gap-2 p-0';

// Discreet dot, centred on the first line
const ITEM =
  'relative pl-[18px] font-body leading-[1.5] text-pretty [overflow-wrap:break-word] ' +
  "before:absolute before:top-[calc(0.75em_-_2.5px)] before:left-1 before:size-[5px] before:rounded-[50%] before:bg-fg-tertiary before:opacity-70 before:content-[''] " +
  '[&_strong]:font-semibold [&_strong]:text-fg ' +
  "[&_code]:rounded-[5px] [&_code]:bg-[rgb(255_255_255/0.08)] [&_code]:px-[5px] [&_code]:py-px [&_code]:text-[0.875em] [&_code]:text-fg [&_code]:[font-family:ui-monospace,'SF_Mono',Menlo,monospace]";

export const ITEM_CURRENT = `${ITEM} text-base text-fg-secondary`;
export const ITEM_OLDER = `${ITEM} text-sm text-fg-tertiary`;

// Earlier versions: folded, quieter
export const OLDER = 'group [border-top:1px_solid_rgb(255_255_255/0.08)] pt-4';

export const OLDER_SUMMARY =
  '-ml-1 inline-flex min-h-7 cursor-pointer [list-style:none] items-center gap-1.5 rounded-sm px-1 font-body text-sm ' +
  'font-medium text-fg-secondary select-none transition-[color] duration-(--duration-quick) ease-out ' +
  'hover:text-fg hover:duration-(--duration-micro) [&::-webkit-details-marker]:hidden ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset)';

export const OLDER_CHEVRON =
  'text-icon-tertiary transition-[transform] duration-(--duration-quick) ease-smooth-out ' +
  'group-open:[transform:rotate(180deg)] motion-reduce:transition-none';

export const OLDER_LIST = 'mt-4 flex flex-col gap-6';

export const RELEASE = 'flex flex-col gap-4';

export const RELEASE_TITLE =
  'm-0 flex items-baseline gap-2 font-body text-sm font-semibold text-fg-secondary tabular-nums';

export const RELEASE_DATE = 'text-xs font-normal text-fg-tertiary';

// One primary capsule, right-aligned like a macOS sheet; the button sits 16 px from the bottom and
// the right edge (concentric)
export const FOOTER =
  `relative flex shrink-0 justify-end p-4 pl-8 max-[640px]:pl-6 ${HAIRLINE_BEFORE} before:top-0`;

// The close button and "Continuer" are capsules 32 px high (the small button size)
export const CLOSE_BUTTON = 'rounded-[16px]! text-icon-secondary!';
export const PRIMARY_BUTTON = 'min-w-[132px] rounded-[16px]!';
