// Class names of the movie and series lists: groups of posters in grids, and the states
// that replace them (loading, empty, skeleton).
//
// movie-grid, movie-card and category-title are also hooks: the sidebar animation (useSidebar)
// holds the grids at their final columns and slides the cards and the group titles.

/** Groups of the library, one under the other */
export const MEDIA_CATEGORIES = 'flex flex-col gap-8';

export const MEDIA_CATEGORY = 'flex flex-col';

/** Heading of a group: takes the focus after a jump from the sidebar, with a ring for the keyboard only */
export const CATEGORY_TITLE =
  'category-title m-0 mb-4 flex items-baseline gap-2 font-heading text-lg font-semibold normal-case ' +
  'tracking-[-0.2px] text-fg-secondary focus:outline-none ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-4 focus-visible:rounded-xs';

export const CATEGORY_COUNT = 'font-medium tracking-[0] text-fg-tertiary tabular-nums';

export const MEDIA_GRID = 'movie-grid grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-6';

// The card lifts on hover and on keyboard focus, and its overlay comes in. The same hand
// cursor goes over every element laid on the poster.
export const MEDIA_CARD =
  'movie-card group/card relative block aspect-[2/3] w-full overflow-hidden rounded-md bg-surface-1 p-0 ' +
  'text-left [border:none] [font:inherit] [color:inherit] [box-shadow:0_2px_8px_rgb(0_0_0/0.35)] ' +
  'transition-[transform,box-shadow] duration-(--duration-base) ease-out [&_*]:cursor-pointer ' +
  "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] " +
  'after:[border:1px_solid_rgb(255_255_255/0.08)] ' +
  '[&:is(:hover,:focus-visible)]:z-2 [&:is(:hover,:focus-visible)]:[transform:scale(1.04)_translateY(-6px)] ' +
  '[&:is(:hover,:focus-visible)]:[box-shadow:0_16px_32px_rgb(0_0_0/0.5),0_0_0_0.5px_rgb(255_255_255/0.12)] ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-2';

export const MEDIA_POSTER =
  'size-full object-cover transition-[filter] duration-(--duration-base) ease-out ' +
  'group-[:is(:hover,:focus-visible)]/card:[filter:brightness(0.7)_contrast(1.1)]';

export const MEDIA_OVERLAY =
  'absolute inset-x-0 bottom-0 z-5 px-4 pb-4 pt-8 opacity-0 [transform:translateY(15px)] ' +
  '[background:linear-gradient(to_top,rgb(0_0_0/0.95)_0%,rgb(0_0_0/0.6)_50%,transparent_100%)] ' +
  'transition-[opacity,transform] duration-(--duration-base) ease-out ' +
  'group-[:is(:hover,:focus-visible)]/card:opacity-100 ' +
  'group-[:is(:hover,:focus-visible)]/card:[transform:translateY(0)]';

export const MEDIA_OVERLAY_TITLE =
  'm-0 mb-1 font-body text-base font-semibold tracking-[0] [text-shadow:0_2px_6px_rgb(0_0_0/0.9)]';

/** Year, then the season count of a series, side by side */
export const MEDIA_YEAR = 'text-sm font-medium text-fg-secondary';
export const MEDIA_YEAR_NEXT = `${MEDIA_YEAR} ms-2`;

/** Line under the year: downloaded here, in progress on the server */
export const MEDIA_STATUS = 'mt-2 flex items-center gap-1.5 text-xs font-medium text-[white]';

/** Result of a search that is not in the library yet */
export const MEDIA_ADD_HINT = 'mt-2 flex items-center gap-1.5 text-xs font-medium text-accent-text';

/** Placeholder poster while the library loads */
export const MEDIA_SKELETON =
  'relative aspect-[2/3] overflow-hidden rounded-sm bg-surface-1 ' +
  "after:absolute after:inset-0 after:content-[''] " +
  'after:[background:linear-gradient(90deg,transparent,rgb(255_255_255/0.03),transparent)] ' +
  'after:animate-[shimmer_1.8s_ease-in-out_infinite]';

export const LOADING_STATE =
  'mt-24 animate-[pulse_2s_ease-in-out_infinite] text-center text-[1.1rem] font-light text-fg-secondary';

export const EMPTY_STATE =
  'mt-24 flex flex-col items-center gap-4 text-center text-base text-fg-secondary [&_p]:m-0';
