import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

// ui-btn is a hook for the download rows, which keep the press scale under reduced motion
const BASE =
  'ui-btn inline-flex shrink-0 items-center justify-center gap-2 py-0 rounded-pill border border-solid ' +
  'enabled:active:[scale:0.96] motion-reduce:enabled:active:[scale:none] ' +
  'font-body font-semibold no-underline select-none whitespace-nowrap box-border outline-none ' +
  'transition-[background-color,border-color,color,opacity,scale] duration-(--duration-quick) ease-out ' +
  'enabled:hover:duration-(--duration-micro) ' +
  'focus-visible:[outline:var(--focus-ring)] focus-visible:outline-offset-(--focus-ring-offset) ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none';

const SIZES = {
  sm: 'h-8 px-3.5 text-xs',
  md: 'h-10 px-4.5 text-sm',
  lg: 'h-12 px-6.5 text-base',
} as const;

const VARIANTS = {
  primary:
    'bg-fill-primary text-[#000000] border-fill-primary ' +
    'enabled:hover:bg-fill-primary-hover enabled:hover:border-fill-primary-hover',
  secondary:
    'bg-glass text-fg border-glass-edge shadow-glass ' +
    'enabled:hover:bg-glass-hover enabled:hover:text-[#ffffff] enabled:hover:border-[rgb(255_255_255/0.18)]',
  ghost:
    'bg-transparent text-fg-secondary border-transparent ' +
    'enabled:hover:bg-glass-hover enabled:hover:text-[#ffffff]',
  danger:
    'bg-[#2c1214] text-danger border-[rgba(229,9,20,0.25)] ' +
    'enabled:hover:bg-[rgba(229,9,20,0.22)] enabled:hover:text-[#ffffff] enabled:hover:border-[rgba(229,9,20,0.45)]',
} as const;

const SPINNER_SIZES = { sm: 16, md: 18, lg: 20 } as const;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      className = '',
      disabled,
      ...props
    },
    ref
  ) => {
    const classNames = [BASE, VARIANTS[variant], SIZES[size], fullWidth ? 'w-full' : '', className]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        ref={ref}
        className={classNames}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="ui-btn-spinner shrink-0 animate-spin" size={SPINNER_SIZES[size]} />
        ) : (
          leftIcon && <span className="inline-flex items-center justify-center shrink-0">{leftIcon}</span>
        )}
        {children && <span>{children}</span>}
        {!isLoading && rightIcon && (
          <span className="inline-flex items-center justify-center shrink-0">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
