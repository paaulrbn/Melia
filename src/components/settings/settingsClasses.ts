// Class names shared by the settings page components.

/** Grouped list: one rounded block on the card surface, no outline */
export const GROUP = 'm-0 overflow-hidden rounded-lg bg-surface-1 p-0';

const ROW_BASE =
  'relative m-0 box-border flex min-h-12 items-center justify-between gap-4 px-4 ' +
  // Hairline between rows, inset from the leading edge
  "not-first:before:pointer-events-none not-first:before:absolute not-first:before:start-4 not-first:before:end-0 not-first:before:top-0 not-first:before:content-[''] " +
  'not-first:before:[border-block-start:1px_solid_var(--border-subtle)]';

export const ROW = {
  plain: `${ROW_BASE} py-2`,
  // Text on two lines and actions: the actions drop under the text when narrow
  wrap: `${ROW_BASE} flex-wrap py-3`,
  // Editing: label then the field, which takes the trailing part of the row
  field: `${ROW_BASE} flex-wrap gap-y-2 py-1.5`,
} as const;

export const ROW_LABEL = 'm-0 shrink-0 text-base font-normal leading-[1.35] text-fg';
export const ROW_LABEL_FIELD =
  'm-0 flex-[0_1_9rem] text-base font-normal leading-[1.35] text-fg';

export const ROW_TEXT = 'flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5';
export const ROW_DETAIL =
  'text-sm leading-[1.4] text-pretty text-fg-tertiary data-[tone=error]:text-danger';
/** Folder path: one line, the full path in the tooltip */
export const ROW_PATH = 'overflow-hidden text-ellipsis whitespace-nowrap tabular-nums';
export const ROW_VALUE =
  'm-0 min-w-0 overflow-hidden text-end text-sm leading-[1.4] text-ellipsis whitespace-nowrap ' +
  'text-fg-secondary select-text data-empty:text-fg-tertiary';
export const ROW_ACTIONS = 'ms-auto flex flex-wrap items-center justify-end gap-2';
export const ROW_INPUT = 'ms-auto max-w-96 flex-[1_1_16rem]';
/** Glass capsule with a transparent native select over it, which takes clicks and keyboard */
export const PICKER =
  'relative box-border flex h-9 items-center gap-2 rounded-pill bg-glass ps-3 pe-2.5 text-sm text-fg ' +
  '[box-shadow:inset_0_0_0_1px_var(--glass-edge),var(--glass-highlight)] ' +
  'transition-[background-color] duration-(--duration-quick) ease-out ' +
  'not-data-disabled:hover:bg-glass-hover not-data-disabled:hover:duration-(--duration-micro) ' +
  'has-focus-visible:[outline:var(--focus-ring)] has-focus-visible:outline-offset-(--focus-ring-offset) ' +
  'data-disabled:text-fg-tertiary';
export const PICKER_VALUE = 'min-w-0 flex-1 overflow-hidden font-medium text-ellipsis whitespace-nowrap';
export const PICKER_SELECT =
  'absolute inset-0 m-0 size-full cursor-pointer rounded-[inherit] border-none border-current bg-transparent p-0 ' +
  'text-transparent opacity-0 [font:inherit] macos:[-webkit-appearance:none] macos:appearance-none disabled:cursor-default';

/** Note under a field, on its own line */
export const ROW_NOTE = 'm-0 flex-[1_0_100%] text-sm leading-[1.4] text-pretty text-fg-tertiary';
