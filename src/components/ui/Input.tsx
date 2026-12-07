import React, { forwardRef, useId } from 'react';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  inputSize?: 'sm' | 'md' | 'lg';
  /** `search`: glass capsule of the top row, meant for `inputSize="sm"`. */
  variant?: 'field' | 'search';
  fullWidth?: boolean;
  containerClassName?: string;
}

const CONTAINER_BASE =
  'group/field relative flex items-center box-border w-full border border-solid ' +
  'transition-[background-color,border-color,box-shadow,outline-color] duration-(--duration-fast) ease-out ' +
  // Focused field: the macOS focus ring around it (fields show it on click too)
  'focus-within:[outline:var(--focus-ring)] focus-within:outline-offset-(--focus-ring-offset)';

const FIELD_SKIN =
  'bg-[rgba(255,255,255,0.04)] [box-shadow:inset_0_1px_1px_rgb(0_0_0/0.2)] ' +
  'focus-within:bg-[rgba(255,255,255,0.06)]';

// Translucent fill over the blurred bar, hairline edge and a soft top highlight, slightly
// brighter on hover; an opaque raised field when less transparency is asked for
const SEARCH_SKIN =
  'rounded-pill border-glass-edge bg-glass [box-shadow:var(--glass-highlight),var(--glass-shadow)] ' +
  'hover:bg-glass-hover focus-within:bg-glass-hover reduced-transparency:border-line ' +
  'reduced-transparency:bg-surface-2 reduced-transparency:hover:bg-surface-2 ' +
  'reduced-transparency:focus-within:bg-surface-2';

const CONTAINER_SIZES = {
  sm: 'h-9 min-h-9',
  md: 'h-[42px] min-h-[42px]',
  lg: 'h-12 min-h-12',
} as const;

const FIELD_RADII = {
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
} as const;

const FIELD_SIZES = {
  sm: 'text-sm',
  md: 'text-[0.9rem]',
  lg: 'text-[0.95rem]',
} as const;

// Inline padding of the field: plain, then making room for the icon or the trailing slot
const PADDING_START = {
  sm: ['ps-3', 'ps-[34px]'],
  md: ['pl-3.5', 'pl-11'],
  lg: ['pl-4', 'pl-11'],
} as const;

const PADDING_END = {
  sm: ['pe-3', 'pe-9'],
  md: ['pr-3.5', 'pr-11'],
  lg: ['pr-4', 'pr-11'],
} as const;

const FIELD_BASE =
  'w-full h-full m-0 py-0 box-border bg-transparent border-none border-current [outline:none] ' +
  'text-fg font-body placeholder:text-fg-placeholder placeholder:opacity-100';

// has-shortcut-hint (set by the caller) makes room for a hint wider than the clear button.
// Narrow window with the sidebar hidden: the hint is not drawn, the field takes its room back.
const SEARCH_FIELD =
  'font-normal [&.has-shortcut-hint]:pe-14 narrow:sidebar-collapsed:text-ellipsis ' +
  'narrow:sidebar-collapsed:[&.has-shortcut-hint]:pe-(--space-sm)';

const SLOT = 'absolute flex items-center justify-center';

// Magnifier: quieter than the text, brighter once the field is in use
const SEARCH_ICON =
  'start-2.5 text-icon-tertiary transition-[color] duration-(--duration-fast) ease-out ' +
  'group-focus-within/field:text-icon-secondary [&_svg]:[stroke-width:1.75]';

// Trailing slot of the search: same gap after it as above and below, measured inside the
// border. Clicks on the shortcut hint go through to the field.
const SEARCH_TRAILING =
  'end-[calc(var(--search-inset)-var(--search-border-width))] has-[>.search-shortcut]:pointer-events-none';

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightElement,
      inputSize = 'md',
      variant = 'field',
      fullWidth = false,
      containerClassName = '',
      className = '',
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id || (label ? `${generatedId}-input` : undefined);

    const isSearch = variant === 'search';
    const isSmall = inputSize === 'sm';

    const wrapperClasses = [
      'flex flex-col gap-1.5',
      isSearch ? 'flex-none' : '',
      fullWidth ? 'w-full' : '',
      containerClassName,
    ]
      .filter(Boolean)
      .join(' ');

    const fieldBorder = error ? 'border-[rgba(255,77,79,0.6)]' : 'border-line-strong';
    const containerClasses = [
      CONTAINER_BASE,
      CONTAINER_SIZES[inputSize],
      isSearch ? SEARCH_SKIN : `${FIELD_SKIN} ${FIELD_RADII[inputSize]} ${fieldBorder}`,
    ].join(' ');

    const fieldClasses = [
      FIELD_BASE,
      FIELD_SIZES[inputSize],
      PADDING_START[inputSize][leftIcon ? 1 : 0],
      PADDING_END[inputSize][rightElement ? 1 : 0],
      isSearch ? SEARCH_FIELD : 'font-medium',
      className,
    ]
      .filter(Boolean)
      .join(' ');

    const iconClasses = isSearch
      ? SEARCH_ICON
      : `${isSmall ? 'start-2.5' : 'left-3.5'} text-fg-secondary`;
    const sideTrailing = isSmall ? 'end-1.5' : 'right-2';
    const trailingClasses = isSearch ? SEARCH_TRAILING : sideTrailing;

    return (
      <div className={wrapperClasses}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-medium leading-[1.2] tracking-[-0.1px] text-fg-tertiary"
          >
            {label}
          </label>
        )}
        <div className={containerClasses}>
          {leftIcon && (
            <span className={`${SLOT} pointer-events-none ${iconClasses}`}>{leftIcon}</span>
          )}
          <input id={inputId} ref={ref} className={fieldClasses} {...props} />
          {rightElement && (
            <span className={`${SLOT} ${trailingClasses}`}>{rightElement}</span>
          )}
        </div>
        {error && <span className="mt-0.5 text-[0.82rem] text-danger">{error}</span>}
        {!error && helperText && <span className="mt-0.5 text-[0.82rem] text-fg-secondary">{helperText}</span>}
      </div>
    );
  }
);

Input.displayName = 'Input';
