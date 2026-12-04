import React, { forwardRef } from 'react';
import { Check } from 'lucide-react';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  containerClassName?: string;
}

// The unchecked fill of the box and the label's font size live in ui.css: the Add page
// overrides them. The rest is utilities, driven by the hidden input (peer).
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      label,
      checked,
      disabled,
      className = '',
      containerClassName = '',
      id,
      ...props
    },
    ref
  ) => {
    const containerClasses = [
      'ui-checkbox-container group inline-flex items-center gap-2.5 select-none',
      disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
      containerClassName,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <label className={containerClasses}>
        <div className="ui-checkbox-box-wrapper relative inline-flex items-center justify-center">
          <input
            id={id}
            type="checkbox"
            ref={ref}
            checked={checked}
            disabled={disabled}
            className={`ui-checkbox-input peer absolute opacity-0 w-full h-full m-0 z-1 ${className}`}
            {...props}
          />
          <div
            className={
              'ui-checkbox-custom flex items-center justify-center size-[18px] box-border rounded-xs ' +
              'border border-solid border-[rgba(255,255,255,0.2)] [transition:var(--transition-smooth)] ' +
              'group-hover:border-[rgba(255,255,255,0.4)] peer-checked:bg-accent peer-checked:border-accent ' +
              'peer-focus-visible:[outline:var(--focus-ring)] peer-focus-visible:outline-offset-(--focus-ring-offset)'
            }
          >
            <Check
              className={
                'text-[white] opacity-0 [transform:scale(0.6)] [transition:var(--transition-smooth)] ' +
                'group-has-checked:opacity-100 group-has-checked:[transform:scale(1)]'
              }
              size={12}
              strokeWidth={3}
            />
          </div>
        </div>
        {label && (
          <span className="ui-checkbox-label font-normal text-fg-secondary [transition:color_0.2s_ease] group-hover:text-fg">
            {label}
          </span>
        )}
      </label>
    );
  }
);

Checkbox.displayName = 'Checkbox';
