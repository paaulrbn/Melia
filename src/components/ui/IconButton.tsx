import React, { forwardRef } from 'react';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'default';
  size?: 'sm' | 'md' | 'lg';
  shape?: 'circle' | 'rounded' | 'pill';
  'aria-label': string;
}

// Resting colours and the transition live in ui.css (.ui-icon-btn*): other stylesheets
// override them per use. Layout, size, shape and the hover, disabled and focus states
// are utilities.
const BASE =
  'ui-icon-btn inline-flex items-center justify-center shrink-0 box-border p-0 outline-none ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset) ' +
  'disabled:cursor-not-allowed';

const HOVER_GLASS =
  'enabled:hover:bg-glass-hover enabled:hover:text-[#ffffff] enabled:hover:border-[rgb(255_255_255/0.18)]';

const VARIANTS = {
  default: `disabled:text-icon-disabled ${HOVER_GLASS}`,
  secondary: `disabled:text-icon-disabled ${HOVER_GLASS}`,
  primary:
    'ui-icon-btn--primary enabled:hover:bg-fill-primary-hover enabled:hover:border-fill-primary-hover ' +
    'disabled:bg-icon-disabled disabled:border-icon-disabled disabled:text-(--bg-base)',
  ghost:
    'ui-icon-btn--ghost disabled:text-icon-disabled enabled:hover:bg-glass-hover enabled:hover:text-[#ffffff]',
  danger:
    'ui-icon-btn--danger disabled:text-icon-disabled ' +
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
