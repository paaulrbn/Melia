// Class names of the app shell: top row, sidebar and the two stacked pages.
//
// Variants (App.css): `sidebar-collapsed:` (the shell has `is-sidebar-collapsed`), `macos:`
// (`is-macos` on <html>), `narrow:` (under 1000px), `reduced-transparency:` and `back-swipe:`
// (a trackpad swipe back is in progress).
//
// Kept as hooks, because scripts or layout.css reach for them: melia-app, melia-page,
// sidebar, t-page, t-page-slide, app-topbar, page-toolbar-heading, page-toolbar-back,
// page-toolbar-back-icon, search-slot, search-field, top-tabs, top-tab, top-tabs-list, top-tabs-pill.
// layout.css holds what the utilities express badly: the timed in and out of the back button
// and top tabs, the swipe and the top row material.

/**
 * Shell: sidebar column, then the content. Opaque background everywhere except behind the
 * sidebar, where the sidebar (and on macOS the native material) shows; on macOS the content
 * paints it instead. Physical side: the sidebar is always on the window's left, like the
 * traffic lights. useSidebar writes --sidebar-docked-width every frame while it slides, and
 * useSidebarWidth writes --sidebar-width; both land on this element.
 */
const APP =
  'melia-app relative grid h-screen overflow-hidden ' +
  'grid-cols-[var(--sidebar-docked-width)_minmax(0,1fr)] grid-rows-[var(--titlebar-height)_minmax(0,1fr)] ' +
  'bg-[linear-gradient(to_right,transparent_var(--sidebar-docked-width),var(--bg-base)_0)] macos:bg-none ' +
  // Inline margin of the content, shared by the page toolbar so both start on the same edge
  '[--content-gutter:var(--space-2xl)] narrow:[--content-gutter:var(--space-xl)] ' +
  '[&.is-resizing-sidebar]:cursor-col-resize [&.is-resizing-sidebar]:select-none';

export function appClass(isSidebarCollapsed: boolean): string {
  // Width the docked sidebar takes from the content: 0 while it is hidden
  return isSidebarCollapsed
    ? `${APP} is-sidebar-collapsed [--sidebar-docked-width:0px]`
    : `${APP} [--sidebar-docked-width:var(--sidebar-width)]`;
}

/** Main content: two pages stacked in the same grid cell, from the window's top edge. */
export const CONTENT =
  'melia-content t-page-slide row-[1/-1] col-[-2/-1] grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] ' +
  'isolate min-h-0 min-w-0 overflow-clip macos:bg-page';

/**
 * One page. The top row covers the first --titlebar-height of each page: scrolling to a
 * section or to a focused control keeps it below the row. Only `clip` on the content, unlike
 * `hidden`, can never be scrolled by scrollIntoView, so the pages stay in place.
 */
export const PAGE =
  'melia-page t-page [grid-area:1/1] min-h-0 min-w-0 overflow-y-auto overscroll-contain ' +
  'scroll-pt-(--titlebar-height) [&_section[id]]:scroll-mt-6';

/** Tab views: content column centred, up to --content-max-width, starting below the top row. */
export const PAGE_LIST =
  'pt-[calc(var(--titlebar-height)+var(--space-lg))] pb-15 ' +
  'px-[max(var(--content-gutter),calc((100%_-_var(--content-max-width))_/_2))]';

// Top row, across the whole window. It floats over the pages (which scroll up to the
// window's top edge) and over the docked sidebar (40), so the window bar stays on top; under
// the dialogs (100).
//
// Columns: docked sidebar | lead | search | trail. Lead and trail share the space equally,
// so the search sits on the axis of the content column. Lead never gets narrower than the
// window bar and the back button: on a narrow window the search shrinks first, then slides
// towards the trailing side; it never covers them. Sidebar hidden: lead | tabs | trail.
export const TOPBAR =
  'app-topbar relative z-50 row-1 col-[1/-1] grid h-(--titlebar-height) min-w-0 items-center ' +
  'grid-cols-[var(--sidebar-docked-width)_1fr_minmax(var(--search-min-width),var(--search-max-width))_minmax(max(var(--content-gutter),calc(var(--caption-buttons-width)+var(--space-sm))),1fr)] ' +
  // Hidden sidebar: lead and trail share the space, the tabs sit on the window's axis; when
  // the lead needs more than its half, the tabs move over instead of covering it. The trail
  // never gets narrower than the smallest search. Trailing edge of the content column
  // (shared by the search) in --topbar-trail-edge.
  'sidebar-collapsed:[--topbar-trail-edge:max(var(--content-gutter),calc(var(--caption-buttons-width)_+_var(--space-sm)),calc((100vw_-_var(--content-max-width))_/_2))] ' +
  'sidebar-collapsed:grid-cols-[var(--sidebar-docked-width)_minmax(min-content,1fr)_auto_auto_minmax(min-content,1fr)]';

/**
 * Window bar then back button. Spans the sidebar column too: docked, the window bar fills
 * it; hidden, that column is 0 wide and both share the lead column. Positioned so the back
 * button paints above the translucent backdrop. An item spanning a flexible column has no
 * automatic minimum: min-w-min keeps the whole title.
 */
export const TOPBAR_LEAD = 'topbar-lead relative col-[1/3] flex min-w-min items-center self-stretch';

/**
 * Traffic lights, logo and toggle. Pinned to the window corner so it never moves between
 * sidebar states: at least as wide as the docked sidebar, or just its content while hidden.
 * The traffic lights are physical window geometry: left, not inline-start; the padding clears
 * them with the same gap as between two toolbar groups.
 */
export const WINDOW_BAR =
  'relative z-50 box-border flex h-full min-w-(--sidebar-docked-width) flex-none items-center gap-2 ' +
  'ps-[calc(var(--window-controls-width)+var(--space-md))] pe-2';

/** Clicks fall through to the drag area. */
export const WINDOW_BAR_LOGO =
  'm-0 flex items-center gap-1 pointer-events-none select-none ' +
  'font-heading text-md leading-none font-extrabold tracking-[-0.015em] [font-stretch:extra-expanded] whitespace-nowrap text-fg';

/**
 * Toggle: colour and scale only, not IconButton's own transition, with a quick hover in
 * and a softer hover out. Pressed, the capsule gives way a little, then springs back.
 */
export const WINDOW_BAR_TOGGLE =
  '[transition:background-color_var(--duration-quick)_var(--ease-out),color_var(--duration-quick)_var(--ease-out),scale_var(--duration-quick)_var(--ease-smooth-out)] ' +
  'hover:[transition-duration:var(--duration-micro)] enabled:active:[scale:0.96] ' +
  'motion-reduce:enabled:active:[scale:none] [&_svg]:[stroke-width:1.75]';

/** Windows caption buttons, above the dialogs so the window can always be closed. */
export const CAPTION_BUTTONS = 'fixed top-0 right-0 z-300 flex h-(--titlebar-height)';

const CAPTION_BUTTON =
  'inline-flex w-[46px] cursor-default items-center justify-center border-none bg-transparent p-0 text-fg ' +
  "[font-family:'Segoe_Fluent_Icons','Segoe_MDL2_Assets'] text-[10px] " +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-2';

export const CAPTION_BUTTON_NEUTRAL =
  `${CAPTION_BUTTON} hover:bg-[rgb(255_255_255/0.08)] active:bg-[rgb(255_255_255/0.05)]`;

export const CAPTION_BUTTON_CLOSE =
  `${CAPTION_BUTTON} hover:bg-[#c42b1c] hover:text-[#ffffff] active:bg-[#b22a1b]`;

/**
 * Slot of the back button. The slot lets clicks fall through to the drag area; only the
 * visible button catches them. Never squeezed: the row keeps room for the whole button, the
 * search gives way. Same edge as the content below (100vw is the window, the docked sidebar
 * is taken out); hidden sidebar: it follows the toggle, 24px from its edge. There, while the
 * button is hidden, the slot takes no room, so its label never pushes the tabs.
 */
export const BACK_SLOT =
  'page-toolbar-heading pointer-events-none inline-grid flex-none items-center ' +
  'ms-[max(var(--content-gutter),calc((100vw_-_var(--sidebar-docked-width)_-_var(--content-max-width))_/_2))] ' +
  'sidebar-collapsed:ms-4 sidebar-collapsed:data-[state=none]:w-0 sidebar-collapsed:data-[state=none]:-me-4';

/**
 * Back button: plain chevron and word, no fill or outline. Its label lands on the content's
 * edge; the chevron hangs in the gutter before it (6px padding + 18px icon + 4px gap = 28px,
 * less than the 32px minimum gutter). The padding is invisible but keeps a 32px-high target.
 * Hidden sidebar: no room before the slot (toggle), the button starts on the title's edge.
 * Narrow window: only the chevron stays (the name is in aria-label). Hover, and a trackpad
 * swipe back in progress: brighter text and chevron, colour only.
 */
export const BACK_BUTTON =
  'page-toolbar-back group/back [grid-area:1/1] inline-flex h-8 items-center gap-1 [justify-self:start] ' +
  '-ms-7 sidebar-collapsed:ms-0 ps-1.5 pe-3 narrow:sidebar-collapsed:px-1.5 ' +
  'rounded-pill border-none bg-transparent font-heading text-base leading-tight font-semibold ' +
  'whitespace-nowrap text-fg-secondary hover:text-fg back-swipe:text-fg ' +
  'active:[scale:0.96] motion-reduce:active:[scale:none] ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset)';

/** Opaque, like the label's colour: see --icon-*. */
export const BACK_ICON =
  'page-toolbar-back-icon shrink-0 [stroke-width:2] text-icon-secondary ' +
  'group-hover/back:text-icon back-swipe:text-icon';

export const BACK_LABEL = 'narrow:sidebar-collapsed:hidden';

/**
 * Search slot, one element for both sidebar states: the text field in the middle column
 * while the sidebar is docked; hidden, a magnifier capsule right after the top tabs (which
 * stay centred on their own) that widens into the field when opened. useSidebar slides and
 * resizes it with the sidebar: its first child is the field, whose width it drives.
 * Hidden, everything that morphs is a function of --fold (0 closed, 1 open; PageToolbar
 * animates it once): the slot's width in the columns, the field's, the tabs', and what fades.
 * One progress for both directions, so closing is the opening played back.
 */
export const SEARCH_SLOT =
  'search-slot relative col-3 sidebar-collapsed:col-4 flex h-9 min-w-0 justify-start [contain:inline-size] ' +
  'sidebar-collapsed:[width:calc(var(--search-open-w,0px)_*_var(--fold))]';

/**
 * The field: a glass capsule with the magnifier and the shortcut. Closed (sidebar hidden) it
 * is the capsule; otherwise the input shows. Same blur as the top row: posters pass under it.
 */
export const SEARCH_FIELD =
  'search-field group/search relative box-border flex h-9 w-full items-center overflow-hidden rounded-pill ' +
  'sidebar-collapsed:shrink-0 ' +
  'sidebar-collapsed:[width:calc(var(--search-capsule-size)_+_(var(--search-open-w,var(--search-capsule-size))_-_var(--search-capsule-size))_*_var(--fold))] ' +
  'border border-solid border-glass-edge bg-glass ps-3 ' +
  'sidebar-collapsed:[padding-inline-start:calc(9px_+_3px_*_var(--fold))] ' +
  '[box-shadow:var(--glass-highlight),var(--glass-shadow)] hover:bg-glass-hover ' +
  'reduced-transparency:border-line reduced-transparency:bg-surface-2 ' +
  '[-webkit-backdrop-filter:blur(24px)_saturate(180%)] [backdrop-filter:blur(24px)_saturate(180%)] ' +
  'transition-[background-color] duration-(--duration-fast) ease-out data-[open=true]:bg-glass-hover ' +
  'focus-within:[outline:var(--focus-ring)] focus-within:outline-offset-(--focus-ring-offset)';

/** Invisible button over the closed capsule: the click target and the focusable trigger. */
export const SEARCH_TRIGGER =
  'absolute inset-0 z-1 cursor-default rounded-pill border-none bg-transparent p-0 ' +
  'group-data-[open=true]/search:pointer-events-none ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset)';

/** Shortcut hint, on the empty docked field only. */
export const SEARCH_HINT =
  'pointer-events-none absolute end-2.5 font-body text-2xs leading-none font-medium whitespace-nowrap ' +
  'text-fg-placeholder transition-opacity duration-(--panel-close-dur) ease-(--panel-ease) data-[visible=false]:opacity-0';

/**
 * Input. Docked it is always there; hidden, it shows in the last part of the fold, like the
 * menu button. --search-docked (0 or 1, registered in layout.css) carries the change of
 * sidebar state on the panel's clock, so the fold's own progress is never delayed by it.
 */
export const SEARCH_INPUT =
  'm-0 h-full min-w-0 flex-1 border-none bg-transparent p-0 ps-2 pe-3 font-body text-sm font-normal text-fg ' +
  '[outline:none] placeholder:text-fg-placeholder placeholder:opacity-100 ' +
  '[--search-docked:1] sidebar-collapsed:[--search-docked:0] ' +
  '[transition:--search-docked_var(--panel-close-dur)_var(--panel-ease)] ' +
  '[opacity:calc(var(--search-docked)_+_(1_-_var(--search-docked))_*_clamp(0,calc((var(--fold)_-_0.6)_*_2.5),1))] ' +
  'narrow:sidebar-collapsed:text-ellipsis';

/** Clear button: same 24px box and place as the hint it replaces, 32px hit area. */
export const SEARCH_CLEAR =
  'relative size-(--search-item-height)! min-h-(--search-item-height)! min-w-(--search-item-height)! ' +
  'text-icon-tertiary transition-[background-color,color] duration-(--duration-fast) ease-out ' +
  'enabled:hover:duration-(--duration-micro) ' +
  "after:absolute after:-inset-1 after:rounded-[50%] after:content-['']";

/**
 * Top tabs: while the sidebar is hidden, the main pages float as a glass capsule in the middle
 * of the top row. Sidebar docked: out of the row, on the window's axis (where it was), hidden
 * and inert. Not a drag area: the tabs take the clicks. Hidden sidebar: in the row, its
 * columns: sidebar space (0px once hidden) | lead | tabs | trail. The sidebar space pushes the
 * middle columns, so half of it is taken back to keep the tabs on the window's axis while it
 * slides. 36px high, the same as the search field.
 */
export const TOP_TABS =
  'top-tabs absolute top-1/2 left-1/2 z-1 box-border h-9 overflow-clip [translate:var(--tabs-follow-x,calc(-50%_-_var(--search-open-w,0px)_*_var(--fold)_/_2))_-50%] rounded-pill border ' +
  'border-solid border-glass-edge bg-glass p-[3px] shadow-glass ' +
  'reduced-transparency:border-line reduced-transparency:bg-surface-2 ' +
  'sidebar-collapsed:relative sidebar-collapsed:top-auto sidebar-collapsed:left-auto sidebar-collapsed:col-3 ' +
  'sidebar-collapsed:ms-3 sidebar-collapsed:me-4 sidebar-collapsed:[translate:var(--tabs-follow-x,calc(var(--sidebar-docked-width)_/_-2_+_2px))_0] ' +
  // Folds into the menu button with the search (--fold, see PageToolbar); also docked, where it
  // fades out as folded as it was and where it was: in the row, the capsule and the search are
  // centred together, so folded it sits half the open field (and the 2px of its margin) left of
  // the axis. Docked, it is placed there by hand, so toggling the sidebar never moves it
  '[width:calc(var(--tabs-full)_+_(var(--search-capsule-size)_-_var(--tabs-full))_*_var(--fold))]';

export const TOP_TABS_LIST =
  'top-tabs-list m-0 flex h-full w-max list-none gap-0.5 p-0 [opacity:clamp(0,calc(1_-_var(--fold)_*_5),1)]';

/**
 * Menu button the tabs fold into while the search is open: fills the capsule and shows in the
 * last part of the fold, as the labels leave in the first.
 */
export const TOP_TABS_MENU =
  'absolute inset-0 z-2 inline-flex items-center justify-center rounded-pill border-none bg-transparent p-0 ' +
  'text-icon-secondary [opacity:clamp(0,calc((var(--fold)_-_0.6)_*_2.5),1)] transition-[color] duration-(--duration-fast) ease-out ' +
  'hover:text-fg focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-2';

/**
 * Tabs: 28px high capsules, label only, regular weight; grey at rest, brighter under the
 * pointer, white on the current page, which also sits on the pill. Concentric with the
 * capsule: pill radius on both.
 */
export const TOP_TAB =
  'top-tab relative z-1 inline-flex h-7 items-center rounded-pill border-none bg-transparent px-3 ' +
  'font-body text-xs leading-none font-normal whitespace-nowrap text-fg-secondary ' +
  'hover:text-fg aria-[current=page]:text-fg narrow:sidebar-collapsed:px-2.5 ' +
  'active:[scale:0.96] motion-reduce:active:[scale:none] ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset)';

/** Downloads in progress: a plain number after the label, so it follows hover and the current page. */
export const TOP_TAB_COUNT = 'ps-1.5 text-inherit tabular-nums';

/** The count's column opens from nothing, so the tabs after it slide instead of jumping. */
export const TOP_TAB_COUNT_SLOT =
  'grid [grid-template-columns:0fr] data-[shown=true]:[grid-template-columns:1fr] ' +
  '[transition:grid-template-columns_var(--duration-fast)_var(--ease-smooth-out)] motion-reduce:[transition:none]';

/** Active tab's pill: TopTabs writes its offset and width, the transition carries it from tab to tab. */
export const TOP_TABS_PILL =
  'top-tabs-pill pointer-events-none absolute top-[3px] left-0 h-7 w-0 rounded-pill bg-glass-active ' +
  '[box-shadow:var(--glass-highlight)] [transform:translateX(0)] ' +
  '[transition:transform_var(--tabs-dur)_var(--tabs-ease),width_var(--tabs-dur)_var(--tabs-ease)] ' +
  '[opacity:clamp(0,calc(1_-_var(--fold)_*_5),1)] ' +
  'reduced-transparency:bg-surface-4 motion-reduce:[transition:none]!';

/**
 * Sidebar: flush with the window's top, left and bottom edges, the traffic lights drawn over
 * its top corner. --sidebar-fill is a light tint over the native window material on macOS;
 * elsewhere, and with less transparency, it is opaque. A single hairline on its right
 * separates it from the content. Out of the grid and always as wide as itself: it slides, its
 * right edge on the docked width, so its content never gets squeezed. The slide is not a CSS
 * transition (useSidebar writes the docked width every frame); only visibility is timed: it
 * flips once the slide out is over.
 */
const SIDEBAR =
  'sidebar fixed top-0 bottom-0 left-0 z-40 box-border flex min-h-0 w-(--sidebar-width) flex-col overflow-clip ' +
  'border-r border-line-subtle bg-(color:--sidebar-fill) [--sidebar-icon-size:16px] ' +
  '[transform:translateX(calc(var(--sidebar-docked-width)_-_var(--sidebar-width)))]';

export function sidebarClass(isCollapsed: boolean): string {
  return isCollapsed
    ? `${SIDEBAR} invisible motion-safe:[transition:visibility_0s_linear_calc(var(--panel-close-dur)*var(--motion-scale))]`
    : `${SIDEBAR} motion-safe:[transition:visibility_0s_linear_0s]`;
}

/**
 * Resize handle along the trailing edge: a thin strip over the hairline. Under the pointer or
 * the keyboard focus, and while dragged, the hairline brightens.
 */
export const SIDEBAR_RESIZER =
  'sidebar-resizer absolute top-0 right-0 bottom-0 z-1 w-1.5 cursor-col-resize touch-none ' +
  'focus-visible:[outline:none] ' +
  "after:absolute after:top-0 after:right-0 after:bottom-0 after:w-px after:bg-transparent after:content-[''] " +
  'after:[transition:background-color_var(--duration-quick)_var(--ease-out)] ' +
  'hover:after:bg-line-strong focus-visible:after:bg-line-strong in-[.is-resizing-sidebar]:after:bg-line-strong';

/** Drag area under the top row. */
export const SIDEBAR_TOP = 'mb-2 h-(--titlebar-height) shrink-0';

export const SIDEBAR_NAV =
  'flex min-h-0 flex-1 flex-col justify-between gap-6 overflow-y-auto overscroll-contain ' +
  'px-(--sidebar-row-inset) pt-0 pb-4';

export const SIDEBAR_LIST = 'm-0 flex list-none flex-col gap-0.5 p-0';

/** Library groups under "Films" or "Séries". */
export const SIDEBAR_TREE = 'mx-0 mt-0.5 mb-2 flex list-none flex-col gap-0.5 p-0';

// One shape for every row of the sidebar, main entries and groups alike:
// - under the pointer or the keyboard focus, the label (and its icon or count, which follow
//   currentColor) brightens, quick in, softer out;
// - the selected row is white on a rounded grey fill: the group on screen, or the main entry
//   when none of its groups is selected;
// - the focus ring is drawn just inside the row, since the sidebar clips.
const ROW =
  'box-border flex w-full items-center rounded-(--sidebar-row-radius) border-none font-body text-xs ' +
  'leading-tight text-start transition-[color,background-color] duration-(--duration-quick) ease-out ' +
  'hover:duration-(--duration-micro) focus-visible:duration-(--duration-micro) ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-2';

const ROW_TEXT = {
  rest: 'text-(color:--sidebar-text) hover:text-(color:--sidebar-text-hover) focus-visible:text-(color:--sidebar-text-hover)',
  selected: 'text-(color:--sidebar-text-active)',
} as const;

function rowFill(isFilled: boolean): string {
  return isFilled ? 'bg-(color:--sidebar-selected-fill)' : 'bg-transparent';
}

/**
 * Main entry: 32px row, 13px label, 16px icon when it has one. The whole row (the button) is the click
 * target. `isActive` is the page on screen; `isFilled` is the fill, which moves to the group
 * on screen when there is one.
 */
export function sidebarLinkClass(isActive: boolean, isFilled: boolean): string {
  return (
    `group/link relative gap-(--sidebar-row-gap) min-h-(--sidebar-row-height) py-1 px-(--sidebar-row-padding) ` +
    `font-medium ${ROW} ${ROW_TEXT[isActive ? 'selected' : 'rest']} ${rowFill(isFilled)}`
  );
}

/** Opaque icon colours (the row's text colour has alpha, see --icon-*); heavier stroke when active. */
export function sidebarLinkIconClass(isActive: boolean): string {
  const color = isActive
    ? 'text-icon [&_svg]:[stroke-width:2]'
    : 'text-icon-tertiary group-hover/link:text-icon-hover group-focus-visible/link:text-icon-hover [&_svg]:[stroke-width:1.75]';
  return (
    'flex shrink-0 transition-[color] duration-(--duration-quick) ease-out ' +
    `group-hover/link:duration-(--duration-micro) group-focus-visible/link:duration-(--duration-micro) ${color}`
  );
}

export const SIDEBAR_LINK_LABEL = 'min-w-0';

/**
 * Library group: full-width row, icon then label then count.
 */
export function sidebarSublinkClass(isCurrent: boolean): string {
  return (
    `group/link gap-(--sidebar-row-gap) min-h-(--sidebar-subrow-height) py-1 px-(--sidebar-row-padding) font-normal ` +
    `${ROW} ${ROW_TEXT[isCurrent ? 'selected' : 'rest']} ${rowFill(isCurrent)}`
  );
}

/**
 * Number of films, and of downloads in progress: aligned digits, at the trailing edge, same
 * colour as its label (follows the hover and active state). Main entries are medium weight:
 * the number stays regular, like the group counts.
 */
export const SIDEBAR_COUNT = 'ms-auto text-inherit font-normal tabular-nums';
