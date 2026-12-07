import React, { forwardRef } from 'react';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'default';
  size?: 'sm' | 'md' | 'lg';
  shape?: 'circle' | 'rounded' | 'pill';
  'aria-label': string;
}

// Resting colours and the transition are wrapped in :where() (no specificity), so any class
// passed by a call site replaces them. Hover only shortens the durations, through
// --icon-btn-dur, so it never overrides a transition set by a call site.
const BASE =
  'inline-flex items-center justify-center shrink-0 box-border p-0 outline-none ' +
  '[:where(&)]:border [:where(&)]:border-solid ' +
  '[:where(&)]:[transition:background-color_var(--icon-btn-dur,var(--duration-quick))_var(--ease-out),border-color_var(--icon-btn-dur,var(--duration-quick))_var(--ease-out),color_var(--icon-btn-dur,var(--duration-quick))_var(--ease-out),box-shadow_var(--icon-btn-dur,var(--duration-quick))_var(--ease-out),opacity_var(--icon-btn-dur,var(--duration-quick))_var(--ease-out),transform_var(--duration-base)_var(--ease-out)] ' +
  'enabled:hover:[--icon-btn-dur:var(--duration-micro)] ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset) ' +
  'disabled:cursor-not-allowed';

const REST_GLASS =
  '[:where(&)]:bg-glass [:where(&)]:border-glass-edge [:where(&)]:text-icon-secondary';

const REST_BARE =
  '[:where(&)]:bg-transparent [:where(&)]:border-transparent [:where(&)]:text-icon-secondary';

const HOVER_GLASS =
  'enabled:hover:bg-glass-hover enabled:hover:text-[#ffffff] enabled:hover:border-[rgb(255_255_255/0.18)]';

const VARIANTS = {
  default: `${REST_GLASS} disabled:text-icon-disabled ${HOVER_GLASS}`,
  secondary: `${REST_GLASS} disabled:text-icon-disabled ${HOVER_GLASS}`,
  primary:
    '[:where(&)]:bg-fill-primary [:where(&)]:border-fill-primary [:where(&)]:text-[#000000] ' +
    'enabled:hover:bg-fill-primary-hover enabled:hover:border-fill-primary-hover ' +
    'disabled:bg-icon-disabled disabled:border-icon-disabled disabled:text-(--bg-base)',
  ghost: `${REST_BARE} disabled:text-icon-disabled enabled:hover:bg-glass-hover enabled:hover:text-[#ffffff]`,
  danger:
    `${REST_BARE} disabled:text-icon-disabled ` +
    'enabled:hover:bg-[#361518] enabled:hover:text-danger enabled:hover:border-[rgba(229,9,20,0.25)]',
} as const;

const SIZES = {
  sm: 'size-8 min-w-8 min-h-8',
  md: 'size-10 min-w-10 min-h-10',
  lg: 'size-12 min-w-12 min-h-12',
} as const;

// A rounded button follows its size; circle and pill ignore it
const SHAPES = {
  circle: { sm: 'rounded-[50%]', md: 'rounded-[50%]', lg: 'rounded-[50%]' },
  pill: { sm: 'rounded-pill', md: 'rounded-pill', lg: 'rounded-pill' },
  rounded: { sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
} as const;

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      icon,
      variant = 'default',
      size = 'md',
      shape = 'rounded',
      className = '',
      'aria-label': ariaLabel,
      title,
      ...props
    },
    ref
  ) => {
    const classNames = [BASE, VARIANTS[variant], SIZES[size], SHAPES[shape][size], className]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        ref={ref}
        type="button"
        className={classNames}
        aria-label={ariaLabel}
        title={title || ariaLabel}
        {...props}
      >
        {icon}
      </button>
    );
  }
);

IconButton.displayName = 'IconButton';
