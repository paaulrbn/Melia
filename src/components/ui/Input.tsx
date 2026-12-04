import React, { forwardRef, useId } from 'react';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  inputSize?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  containerClassName?: string;
}

// The field box (fill, border, radius, shadow, focus ring), the field's padding and the
// offsets of the icon and trailing slot live in ui.css (.ui-input-*): the toolbar search
// overrides them. Layout, size and text styles are utilities.
const CONTAINER_SIZES = {
  sm: 'h-9 min-h-9',
  md: 'h-[42px] min-h-[42px]',
  lg: 'h-12 min-h-12',
} as const;

const FIELD_SIZES = {
  sm: 'text-sm',
  md: 'text-[0.9rem]',
  lg: 'text-[0.95rem]',
} as const;

const FIELD_BASE =
  'ui-input-field w-full h-full m-0 box-border bg-transparent border-none border-current [outline:none] ' +
  'text-fg font-body font-medium placeholder:text-fg-placeholder placeholder:opacity-100';

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightElement,
      inputSize = 'md',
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

    const wrapperClasses = [
      'ui-input-wrapper flex flex-col gap-1.5',
      fullWidth ? 'w-full' : '',
      containerClassName,
    ]
      .filter(Boolean)
      .join(' ');

    const containerClasses = [
      'ui-input-container relative flex items-center box-border w-full',
      `ui-input-container--${inputSize}`,
      CONTAINER_SIZES[inputSize],
      error ? 'ui-input-container--error' : '',
      leftIcon ? 'ui-input-container--has-left-icon' : '',
      rightElement ? 'ui-input-container--has-right-element' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const fieldClasses = [FIELD_BASE, FIELD_SIZES[inputSize], className].filter(Boolean).join(' ');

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
            <span className="ui-input-icon--left absolute flex items-center justify-center pointer-events-none">
              {leftIcon}
            </span>
          )}
          <input id={inputId} ref={ref} className={fieldClasses} {...props} />
          {rightElement && (
            <span className="ui-input-element--right absolute flex items-center justify-center">
              {rightElement}
            </span>
          )}
        </div>
        {error && <span className="mt-0.5 text-[0.82rem] text-danger">{error}</span>}
        {!error && helperText && <span className="mt-0.5 text-[0.82rem] text-fg-secondary">{helperText}</span>}
      </div>
    );
  }
);

Input.displayName = 'Input';
