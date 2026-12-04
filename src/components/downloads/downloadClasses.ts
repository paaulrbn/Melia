// Class names of the download lists and rows, shared with the episode list of the series page.

// Rows sit 4px inside the card (p-1), so their corners are concentric: 14 - 4 = 10 (rounded-md).
// The poster column is 40px wide (w-10) with a 12px gap (gap-3): titles start 64px in (start-16).

/** Grouped list on a card */
export const DL_LIST = 'm-0 list-none rounded-lg bg-surface-1 p-1';

/** Episodes under a series row: no card of their own */
export const DL_EPISODES = 'm-0 list-none p-0';

// A slot holds one row. It grows in when it appears and folds away through its height when it
// leaves (see PresenceList); the entrance keyframes are in ui.css
const SLOT_BASE =
  'relative grid grid-rows-[1fr] ' +
  'motion-safe:[&[data-enter]:not([data-presence])]:animate-[dl-slot-enter_250ms_var(--ease-smooth-out)_both] ' +
  'data-[presence=leaving]:grid-rows-[0fr] data-[presence=leaving]:opacity-0 ' +
  'motion-safe:data-[presence=leaving]:transition-[grid-template-rows,opacity] ' +
  'motion-safe:data-[presence=leaving]:duration-(--duration-quick) ' +
  'motion-safe:data-[presence=leaving]:ease-smooth-out';

/** Slot of a list: a hairline above every row but the first */
export const DL_SLOT =
  `${SLOT_BASE} ` +
  "not-first:before:pointer-events-none not-first:before:absolute not-first:before:start-16 not-first:before:end-3 " +
  "not-first:before:top-0 not-first:before:h-px not-first:before:bg-line-subtle not-first:before:content-['']";

/** Slot of an episode list: a hairline above every row, the series row is above the first */
export const DL_SLOT_EPISODE =
  `${SLOT_BASE} ` +
  "before:pointer-events-none before:absolute before:start-16 before:end-3 before:top-0 before:h-px " +
  "before:bg-line-subtle before:content-['']";

export const DL_SLOT_INNER = 'min-h-0 overflow-hidden';

// The whole row is the target, but not while the pointer is on one of its buttons
const ROW_HOVER =
  '[&:hover:not(:has(.dl-row-actions>:hover))]:bg-surface-2 ' +
  '[&:hover:not(:has(.dl-row-actions>:hover))]:duration-(--duration-micro)';

// Keyboard focus on the title: the ring goes round the whole row, inside the card
const ROW_FOCUS =
  'has-[>.dl-row-text>.dl-row-hit:focus-visible]:[outline:var(--focus-ring)] ' +
  'has-[>.dl-row-text>.dl-row-hit:focus-visible]:-outline-offset-3';

// dl-row, is-clickable, is-dimmed, dl-row-text, dl-row-hit and dl-row-actions are also hooks
// for the episode rules of series.css
const ROW_BASE =
  'dl-row relative flex min-w-0 items-center gap-3 rounded-md px-3 py-2.5 ' +
  `transition-[background-color] duration-(--duration-quick) ease-out ${ROW_FOCUS}`;

export function rowClasses(clickable: boolean, episode: boolean, dimmed: boolean): string {
  return [
    ROW_BASE,
    episode ? 'ps-16' : '',
    clickable ? `is-clickable ${ROW_HOVER}` : '',
    dimmed ? 'is-dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Poster, 2:3: the icon waits behind it, a hairline edge goes over the image */
export const DL_THUMB =
  'relative grid w-10 flex-none aspect-[2/3] place-items-center overflow-hidden rounded-[6px] bg-surface-2 ' +
  "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] " +
  'after:[box-shadow:inset_0_0_0_1px_rgb(255_255_255/0.1)]';
export const DL_THUMB_ICON = 'text-icon-tertiary';
export const DL_THUMB_IMG = 'absolute inset-0 size-full object-cover';

export const DL_TEXT = 'dl-row-text flex min-w-0 flex-1 flex-col';

const TITLE =
  'm-0 max-w-full border-none p-0 [background:none] font-body text-base leading-[1.375] text-start';

/** Title of a row: an episode sits under its series in regular weight, a missing one steps back */
export function titleClasses(episode: boolean, dimmed: boolean, hit: boolean): string {
  return [
    TITLE,
    episode ? 'font-normal' : 'font-semibold',
    dimmed ? 'text-fg-tertiary' : 'text-fg',
    // Title button stretched over the row: the row is one target, the actions sit above it
    hit
      ? "dl-row-hit cursor-pointer after:absolute after:inset-0 after:rounded-md after:content-[''] focus-visible:[outline:none]"
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export const DL_TITLE_TEXT = 'block overflow-hidden text-ellipsis whitespace-nowrap';

/** Line under a title: lighter than the title, darker than the figures */
export const DL_SUBTITLE =
  'm-0 overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-[1.5] text-fg-secondary';

/** Summary of an episode: grey, two lines at most */
export const DL_DESCRIPTION =
  'm-0 mt-0.5 line-clamp-2 max-w-[65ch] text-sm leading-[1.5] text-fg-tertiary text-pretty';

// Figures spaced apart, no separator; tabular digits so they do not jiggle each second
export const DL_DETAIL =
  'm-0 mt-0.5 flex flex-wrap gap-x-4 gap-y-0 text-sm leading-[1.5] text-fg-secondary tabular-nums ' +
  '[&>span]:whitespace-nowrap';

/** State word before the figures, with its small icon */
export const DL_STATUS = 'inline-flex items-center gap-2';
export const DL_STATUS_ERROR = 'text-danger';
export const DL_STATUS_ICON = 'flex-none text-icon-tertiary';

export const DL_BAR = 'mt-2';

// Actions above the stretched title; the gaps between them let clicks through to it
export const DL_ACTIONS =
  'dl-row-actions relative z-1 flex flex-none items-center gap-2 pointer-events-none ' +
  '[&>*]:pointer-events-auto [&_.ui-btn:active:not(:disabled)]:[scale:0.96]';

// Round glass button, the family of the movie page's pause and cancel. Running: dimmed, no hover
const ACTION_BASE =
  'inline-grid size-8 cursor-pointer place-items-center rounded-pill border-none bg-glass p-0 text-icon-secondary ' +
  '[box-shadow:inset_0_0_0_0.5px_var(--glass-edge),var(--glass-highlight)] ' +
  'transition-[background-color,color,scale] duration-(--duration-quick) ease-out ' +
  'enabled:hover:duration-(--duration-micro) enabled:active:[scale:0.96] ' +
  'disabled:cursor-default disabled:opacity-60 ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset)';

export const DL_ACTION = `${ACTION_BASE} enabled:hover:bg-glass-active enabled:hover:text-icon`;
export const DL_ACTION_DESTRUCTIVE = `${ACTION_BASE} enabled:hover:bg-[rgb(255_77_79/0.16)] enabled:hover:text-danger`;

// Series group: the episodes grow and fold through their height (grid rows 0fr to 1fr), the
// chevron flips with scaleY. The classes read data-open on the group, which carries `group`.
export const DL_GROUP_CHEVRON =
  '[transform:scaleY(1)] group-data-[open=true]:[transform:scaleY(-1)] [&_path]:[vector-effect:non-scaling-stroke] ' +
  'motion-safe:transition-[transform] motion-safe:duration-250 motion-safe:ease-smooth-out';

// The series' own bar folds away while its episodes are shown (they carry their own)
export const DL_GROUP_BAR =
  'grid grid-rows-[1fr] group-data-[open=true]:grid-rows-[0fr] group-data-[open=true]:opacity-0 ' +
  'motion-safe:[transition:grid-template-rows_250ms_var(--ease-smooth-out),opacity_var(--duration-quick)_var(--ease-out)]';
export const DL_GROUP_BAR_INNER = 'min-h-0 overflow-hidden';

export const DL_GROUP_PANEL =
  'grid grid-rows-[0fr] group-data-[open=true]:grid-rows-[1fr] ' +
  'motion-safe:[transition:grid-template-rows_250ms_var(--ease-smooth-out)]';
export const DL_GROUP_PANEL_INNER =
  'min-h-0 overflow-hidden opacity-0 [filter:blur(var(--blur-small))] ' +
  'group-data-[open=true]:opacity-100 group-data-[open=true]:[filter:blur(0)] ' +
  'motion-safe:[transition:opacity_250ms_var(--ease-smooth-out),filter_250ms_var(--ease-smooth-out)]';
