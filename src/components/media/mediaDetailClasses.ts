// Class names of the movie and series detail pages (MediaDetailLayout and the views around it).
//
// The page sets three variables that the classes below read: --detail-gutter (inline padding
// of the hero and the body, a centred column up to --detail-max-width), --detail-poster-width
// (resolved against the hero or the body, which share the same width, and capped by the window
// height) and --detail-axis (the line where title, facts, main action and summary start, after
// the poster). --detail-control-height is the height of the side actions of a row.
//
// Spacing: 4 inside a line, 8 title to facts, 12 between controls, 16 inside a group, 24 between
// groups, 32 poster to text and hero bottom, 48 hero top.

/** The page: the backdrop bleeds to the edges, everything else stays in a centred column */
export const DETAIL_PAGE =
  'relative pb-12 ' +
  '[--detail-gutter:max(var(--content-gutter),calc((100%_-_var(--detail-max-width))_/_2))] ' +
  '[--detail-poster-width:clamp(128px,min(16cqi,30vh),208px)] ' +
  '[--detail-axis:calc(var(--detail-poster-width)_+_32px)] ' +
  '[--detail-control-height:44px]';

// detail-narrow (560px) and detail-medium (720px) are container-query variants (App.css) that
// read the hero or the body (both are containers), not the whole page: containment on the page
// would trap its confirmation dialogs.

// Legibility scrim, after the backdrop: eased stops (no visible band), fully opaque at the
// bottom so the header melts into the page, darker on the leading side where the text sits,
// a light shade at the top under the toolbar line.
const HERO_SCRIM =
  "after:pointer-events-none after:absolute after:inset-0 after:-z-1 after:content-[''] " +
  'after:[background:linear-gradient(to_top,var(--bg-base)_0%,rgb(var(--bg-base-rgb)/0.9)_18%,rgb(var(--bg-base-rgb)/0.66)_38%,rgb(var(--bg-base-rgb)/0.3)_64%,rgb(var(--bg-base-rgb)/0.18)_84%,rgb(var(--bg-base-rgb)/0.36)_100%),linear-gradient(to_right,rgb(var(--bg-base-rgb)/0.72)_0%,rgb(var(--bg-base-rgb)/0.36)_40%,rgb(var(--bg-base-rgb)/0)_72%)]';

/**
 * Visual header: half the window, up to 600px, plus the top row it runs behind. Content sits at
 * the bottom: a line arriving late (director) pushes the title up, not the main action down.
 */
export const DETAIL_HERO =
  'relative isolate flex min-h-[calc(clamp(320px,50vh,600px)_+_var(--titlebar-height))] items-end ' +
  'bg-surface-1 px-(--detail-gutter) pt-[calc(48px_+_var(--titlebar-height))] pb-8 @container ' +
  HERO_SCRIM;

/** Backdrop: its plain background shows until the image fades in (instant when cached) */
export const DETAIL_BACKDROP =
  'absolute inset-0 -z-1 bg-cover [background-position:center_20%] data-[status=pending]:opacity-0 ' +
  'data-[status=faded-in]:motion-safe:animate-[ui-fade-in_var(--duration-slow)_var(--ease-in-out)_both]';

export const DETAIL_HERO_INNER = 'flex w-full min-w-0 items-end gap-8';

/** Poster: contact shadow plus a soft lift, it floats over the backdrop. Gone on a narrow page. */
export const DETAIL_POSTER =
  'aspect-[2/3] w-(--detail-poster-width) flex-none rounded-[12px] object-cover ' +
  '[box-shadow:0_2px_6px_rgb(0_0_0/0.35),0_24px_48px_-12px_rgb(0_0_0/0.7)] ' +
  '[outline:1px_solid_oklch(1_0_0/0.1)] -outline-offset-1 detail-narrow:hidden';

export const DETAIL_INTRO = 'flex min-w-0 max-w-[46rem] flex-1 flex-col';

/** Focus lands on the title when the page opens: ring for the keyboard only */
export const DETAIL_TITLE =
  'm-0 font-heading text-2xl leading-[1.1] font-bold tracking-[-0.02em] text-balance wrap-break-word text-fg ' +
  '[text-shadow:0_2px_16px_rgb(0_0_0/0.5)] focus:[outline:none] ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-4 focus-visible:rounded-xs ' +
  'detail-medium:text-xl';

/** Director, first line of the facts group, in their quiet style; fades in when it arrives late */
export function creditClasses(arrived: boolean): string {
  return [
    'm-0 mt-2 text-base leading-[1.4] font-medium text-balance wrap-break-word text-fg-secondary',
    arrived ? 'motion-safe:animate-[ui-fade-in_var(--duration-fast)_var(--ease-in-out)_both]' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Secondary facts: quiet, one line, no separators (the gap does the job). Tighter under a credit. */
export function factsClasses(hasCredit: boolean): string {
  return (
    `m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 ${hasCredit ? 'mt-1' : 'mt-2'} ` +
    'text-base leading-[1.4] font-medium text-fg-secondary tabular-nums'
  );
}

/** Link at the end of the facts: same text, brighter under the pointer, an arrow says it leaves the app */
export const DETAIL_LINK =
  'm-0 inline-flex cursor-pointer items-center gap-0.5 rounded-xs border-none p-0 [background:none] ' +
  'text-inherit [font:inherit] transition-[color] duration-(--duration-quick) ease-out ' +
  'hover:text-fg hover:duration-(--duration-micro) ' +
  'focus-visible:text-fg focus-visible:duration-(--duration-micro) ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-2';

/** The three dots touch, as in the brand mark; a little room before the name */
export const DETAIL_LINK_MARK = 'me-1 flex-none';

/** Main action, or what stands in for it while the movie cannot be played */
export const DETAIL_PRIMARY = 'mt-6 flex flex-col items-start gap-4';

export const DETAIL_ACTIONS = 'flex flex-wrap items-center gap-3';

/** Add page: Add and the quality share a taller row */
export const DETAIL_ACTIONS_ADD = `${DETAIL_ACTIONS} [--detail-control-height:52px]`;

/** Add page: Add and the quality on one row, the local download option below, then the status */
export const DETAIL_ADD = 'flex flex-col items-start gap-3';

// White fills: a white ring between two dark bands (the shadow fills the offset gap and extends
// past the ring), so it shows on the dark page and on a light fanart alike
const WHITE_RING =
  'focus-visible:[outline:2px_solid_#ffffff] focus-visible:outline-offset-2 ' +
  'focus-visible:[box-shadow:0_0_0_6px_var(--bg-base)]';

/**
 * Play: the one strong element of the page. Solid white fill, text and filled icon in the app
 * background colour, the largest target, slightly grey on hover, pressed feedback. Solid, not
 * translucent: the fanart never shows through. Dimmed until a quality is picked; while adding
 * it stays solid with a spinner.
 */
export const DETAIL_PLAY =
  'inline-flex h-13 items-center gap-2 rounded-pill border-none bg-fill-primary ps-6 pe-8 ' +
  'font-body text-base leading-none font-semibold whitespace-nowrap text-page ' +
  '[box-shadow:0_1px_2px_rgb(0_0_0/0.4),0_12px_32px_-12px_rgb(0_0_0/0.8)] ' +
  'transition-[background-color,scale] duration-(--duration-quick) ease-out ' +
  'enabled:hover:bg-fill-primary-hover enabled:hover:duration-(--duration-micro) ' +
  'enabled:active:[scale:0.96] disabled:cursor-default disabled:not-aria-busy:opacity-50 ' +
  WHITE_RING;

/** Room of the play button while the episodes arrive */
export const DETAIL_PLAY_PENDING = 'invisible';

export const DETAIL_PLAY_ICON = 'flex-none';

// Side actions: smaller, translucent glass capsules over the backdrop (blurred fill, hairline
// rim, light on the top edge), no outline; they sit next to Play without competing with it.
const CAPSULE =
  'inline-flex h-(--detail-control-height) items-center justify-center gap-2 rounded-pill border-none ' +
  'font-body leading-none whitespace-nowrap ' +
  'transition-[background-color,color,scale] duration-(--duration-quick) ease-out';

const GLASS =
  'bg-glass-hover backdrop-blur-[16px] backdrop-saturate-[160%] ' +
  '[box-shadow:inset_0_0_0_0.5px_var(--glass-edge),var(--glass-highlight)] ' +
  '[@media(prefers-reduced-transparency:reduce)]:bg-surface-3 ' +
  '[@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none';

const GLASS_HOVER =
  'hover:bg-glass-active hover:duration-(--duration-micro) ' +
  '[@media(prefers-reduced-transparency:reduce)]:hover:bg-surface-4';

const QUIET_RING = 'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset)';

/** Side action: text and icon, icon only (square, quieter colour until hovered) or destructive */
export function quietButton(kind: 'text' | 'icon' | 'danger'): string {
  const press = 'active:[scale:0.96]';
  if (kind === 'text') {
    return `${CAPSULE} ${GLASS} ${GLASS_HOVER} ps-3 pe-4 text-sm font-semibold text-fg ${press} ${QUIET_RING}`;
  }
  const square = 'w-(--detail-control-height) p-0 text-sm font-semibold text-fg-secondary';
  if (kind === 'icon') {
    return `${CAPSULE} ${GLASS} ${GLASS_HOVER} ${square} ${press} ${QUIET_RING}`;
  }
  return (
    `${CAPSULE} ${GLASS} ${square} hover:bg-[rgb(255_77_79/0.16)] hover:text-danger ` +
    `hover:duration-(--duration-micro) ${press} ${QUIET_RING}`
  );
}

/**
 * New search: the main action of a movie that cannot be played (never shown next to Play), so
 * it gets the same solid white fill, at the side actions' size. Dimmed when unavailable; while
 * searching it stays solid with its spinner.
 */
export const DETAIL_SEARCH =
  `${CAPSULE} bg-fill-primary ps-3 pe-4 text-sm font-semibold text-page ` +
  'enabled:hover:bg-fill-primary-hover enabled:hover:duration-(--duration-micro) ' +
  'enabled:active:[scale:0.96] disabled:cursor-default disabled:not-aria-busy:opacity-50 ' +
  WHITE_RING;

/**
 * Quality: a glass capsule sized to its content, "Qualité" in grey and the value in white. The
 * native select lies over it, transparent: it takes the clicks (native menu) and the keyboard,
 * the capsule shows its states. Disabled while adding or searching: dimmed, no hover or press
 * feedback.
 */
export const QUALITY = [
  CAPSULE,
  GLASS,
  GLASS_HOVER,
  'relative max-w-full ps-4 pe-3 text-sm font-medium text-fg active:[scale:0.96]',
  'data-disabled:opacity-50 data-disabled:hover:bg-glass-hover data-disabled:active:[scale:none]',
  '[@media(prefers-reduced-transparency:reduce)]:data-disabled:hover:bg-surface-3',
  'has-[select:focus-visible]:[outline:var(--focus-ring)] has-[select:focus-visible]:outline-offset-(--focus-ring-offset)',
].join(' ');

export const QUALITY_TEXT = 'inline-flex min-w-0 items-baseline gap-2';
export const QUALITY_LABEL = 'flex-none text-fg-secondary';
export const QUALITY_VALUE = 'min-w-0 overflow-hidden text-ellipsis font-semibold text-fg';
export const QUALITY_CHEVRON = 'flex-none text-fg-secondary';

export const QUALITY_SELECT =
  'absolute inset-0 m-0 size-full cursor-pointer rounded-[inherit] border-none p-0 ' +
  '[background:transparent] text-transparent opacity-0 [font:inherit] macos:appearance-none disabled:cursor-default';

/** Option of the Add row: starts on the row's leading edge, the box centred on its first line */
export const DETAIL_OPTION =
  'items-start! [&_.ui-checkbox-box-wrapper]:mt-px ' +
  '[&_.ui-checkbox-input:not(:checked)+.ui-checkbox-custom]:bg-glass-hover ' +
  '[&_.ui-checkbox-label]:text-sm [&_.ui-checkbox-label]:leading-5 [&_.ui-checkbox-label]:text-pretty';

/** Not out yet, or not found: icon, one strong line, one explanation */
export const DETAIL_MISSING = 'flex flex-col gap-4';
export const DETAIL_STATE = 'flex max-w-[36rem] items-start gap-3';
/** 20px icon centred on the 22px first line of the title */
export const DETAIL_STATE_ICON = 'mt-px flex-none text-fg-secondary';
export const DETAIL_STATE_TEXT = 'min-w-0';
export const DETAIL_STATE_TITLE = 'm-0 text-base leading-[1.375] font-semibold text-balance text-fg';
export const DETAIL_STATE_DETAIL = 'm-0 mt-1 text-sm leading-[1.5] text-pretty text-fg-secondary';

/**
 * Below the header: notices and summary, on the same axis as the title (after the poster when
 * there is one, the whole width under a narrow container), at most 46rem wide. The seasons and
 * episodes of a series take the whole width instead (DETAIL_WIDE).
 */
export function bodyClasses(withPoster: boolean): string {
  const column = withPoster
    ? '*:w-[min(100%_-_var(--detail-axis),46rem)] *:ms-(--detail-axis) detail-narrow:*:w-full detail-narrow:*:ms-0'
    : '*:w-[min(100%,46rem)]';
  return (
    'flex flex-col items-start gap-6 px-(--detail-gutter) pt-2 pb-0 @container ' +
    `[&_.status-banner]:mb-0 ${column}`
  );
}

export const DETAIL_WIDE = 'mt-4 ms-0! w-full!';

export const DETAIL_SECTION = 'flex flex-col gap-2';

export const DETAIL_OVERVIEW =
  'm-0 max-w-[65ch] text-base leading-[1.6] text-pretty text-[#d6d6d6] select-text';

/** Progress or error line; always in the DOM so it is announced, and out of the column while empty */
export function statusClasses(isError: boolean): string {
  return `m-0 text-sm empty:absolute ${isError ? 'text-danger' : 'text-fg-secondary'}`;
}

/**
 * Download in progress (on the server or on this computer): in the place of the actions row, no
 * plate. Title and figures like the other states of the page, a thin bar the row's width, round
 * glass buttons. White and grey only: the bar is the one moving element.
 */
export const TRANSFER = 'box-border flex w-[min(100%,28rem)] flex-col gap-3';
export const TRANSFER_HEAD = 'flex min-w-0 items-center gap-4';
export const TRANSFER_TEXT = 'min-w-0 flex-1';
export const TRANSFER_TITLE =
  'm-0 overflow-hidden font-body text-base leading-[1.375] font-semibold text-ellipsis whitespace-nowrap text-fg';
/** Figures spaced apart, no separator; tabular digits so they do not jiggle each second */
export const TRANSFER_DETAIL =
  'm-0 mt-1 flex flex-wrap gap-x-4 gap-y-0 text-sm leading-[1.5] text-fg-secondary tabular-nums [&>span]:whitespace-nowrap';
export const TRANSFER_ACTIONS = 'flex flex-none gap-2';

// Seasons and episodes of a series, under the summary. The episodes are rows of the downloads
// page: the number takes the place of the poster, so the titles start on the same edge.

export const EPISODES_PANEL = 'flex min-w-0 flex-col gap-4';

/** Seasons on the leading side, the season download on the trailing side; it goes under the tabs when the two do not fit */
export const EPISODES_BAR =
  'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 [--detail-control-height:36px]';

/** Buttons that act on the whole season */
export const EPISODES_SEASON_ACTIONS = 'flex flex-wrap items-center gap-2';

export const EPISODES_SEASON_DOWNLOAD = 'flex-none disabled:cursor-default';

/** Another season: the list comes back with a short fade, not a jump */
export const EPISODES_FADE = 'motion-safe:animate-[ui-fade-in_var(--duration-quick)_var(--ease-in-out)_both]';

/** Episodes on their way: empty rows the size of an episode with its summary */
export const EPISODES_PLACEHOLDER = 'h-21';

export const EPISODES_EMPTY = 'm-0 py-6 text-sm leading-[1.5] text-fg-secondary';

/** "Recherche en cours" in the place of the actions, until the episode is in the queue */
export const EPISODE_SEARCHING = 'inline-flex items-center gap-2 px-2 text-sm whitespace-nowrap text-fg-secondary';

/**
 * Number in the poster column. A playable row shows a play icon in its place under the pointer
 * or the keyboard focus (scale, opacity and blur swap). An episode absent from the server steps
 * back with its title.
 */
export function episodeIndexClasses(dimmed: boolean): string {
  return [
    'relative grid w-10 flex-none place-items-center text-sm font-medium tabular-nums',
    dimmed ? 'text-fg-tertiary opacity-70' : 'text-fg-secondary',
  ].join(' ');
}

const ICON_SWAP =
  '[grid-area:1/1] [transition:opacity_var(--icon-swap-dur)_var(--icon-swap-ease),scale_var(--icon-swap-dur)_var(--icon-swap-ease),filter_var(--icon-swap-dur)_var(--icon-swap-ease)] ' +
  'motion-reduce:[transition:none]';

export const EPISODE_INDEX_NUMBER =
  `${ICON_SWAP} episode-active:opacity-0 episode-active:[scale:var(--icon-swap-start-scale)] ` +
  'episode-active:[filter:blur(var(--icon-swap-blur))]';

export const EPISODE_INDEX_PLAY =
  `${ICON_SWAP} text-icon opacity-0 [scale:var(--icon-swap-start-scale)] [filter:blur(var(--icon-swap-blur))] ` +
  'episode-active:opacity-100 episode-active:[scale:1] episode-active:[filter:blur(0)]';

// Season tabs: segmented control, the pill slides to the chosen season. A long list scrolls
// sideways.

export const SEASON_TABS =
  'max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-pill [scrollbar-width:none] ' +
  '[&::-webkit-scrollbar]:hidden';

export const SEASON_TABS_TRACK =
  'relative inline-flex items-center gap-0.5 rounded-pill bg-surface-1 p-[3px]';

/** The ring goes inside the tab: the scroll area would cut it outside */
export const SEASON_TAB =
  'relative z-1 h-[30px] cursor-pointer rounded-pill border-none [background:transparent] px-3 ' +
  'font-body text-sm leading-none font-medium whitespace-nowrap text-fg-secondary ' +
  'transition-[color] duration-(--duration-quick) ease-out motion-reduce:transition-none ' +
  'hover:text-fg hover:duration-(--duration-micro) aria-selected:text-fg ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-3';

/** Position and width are written by SeasonTabs; the transition is the tween between two seasons */
export const SEASON_TABS_PILL =
  'pointer-events-none absolute top-[3px] left-0 z-0 h-[30px] w-0 rounded-pill bg-surface-3 ' +
  '[box-shadow:inset_0_0_0_0.5px_var(--glass-edge),var(--glass-highlight)] [transform:translateX(0)] ' +
  '[transition:transform_var(--tabs-dur)_var(--tabs-ease),width_var(--tabs-dur)_var(--tabs-ease)] ' +
  'will-change-[transform,width] motion-reduce:[transition:none]';
