import React from 'react';

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: number;
  variant?: 'accent' | 'server' | 'success';
  isPaused?: boolean;
  indeterminate?: boolean;
  size?: 'xs' | 'sm' | 'md';
}

const CONTAINER_BASE = 'w-full bg-[rgba(255,255,255,0.08)] overflow-hidden box-border';

const CONTAINER_SIZES = {
  xs: 'h-[3px] rounded-[2px]',
  sm: 'h-1 rounded-pill',
  md: 'h-1.5 rounded-pill',
} as const;

const MIN_WIDTHS = { xs: '3px', sm: '4px', md: '6px' } as const;

const BAR_BASE = 'relative h-full rounded-[inherit] overflow-hidden [transition:width_0.3s_ease]';

const VARIANT_FILLS = {
  accent: 'bg-accent',
  server: 'bg-(--status-server)',
  success: 'bg-(--status-local)',
} as const;

// Moving highlight over the bar, not drawn on the success bar or while paused
const GLOW =
  'after:content-[""] after:absolute after:inset-0 after:pointer-events-none ' +
  'after:bg-[linear-gradient(90deg,rgba(255,255,255,0)_0%,rgba(255,255,255,0.22)_50%,rgba(255,255,255,0)_100%)] ' +
  'after:bg-size-[160px_100%] after:animate-[progressGlow_2s_linear_infinite]';

const INDETERMINATE =
  'w-full animate-[indeterminate_1.5s_linear_infinite] ' +
  'bg-[linear-gradient(90deg,transparent,var(--accent-primary),transparent)]';

export function ProgressBar({
  value = 0,
  variant = 'accent',
  isPaused = false,
  indeterminate = false,
  size = 'md',
  className = '',
  ...props
}: Readonly<ProgressBarProps>) {
  const clampedValue = Math.min(100, Math.max(0, value));
  const minWidth = clampedValue > 0 ? MIN_WIDTHS[size] : 0;

  const containerClasses = [CONTAINER_BASE, CONTAINER_SIZES[size], className].filter(Boolean).join(' ');

  let fill: string = VARIANT_FILLS[variant];
  if (isPaused) fill = 'bg-[#555555]';
  else if (indeterminate) fill = '';

  const barClasses = [
    BAR_BASE,
    fill,
    variant !== 'success' && !isPaused ? GLOW : '',
    indeterminate ? INDETERMINATE : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={containerClasses}
      {...props}
    >
      <div
        className={barClasses}
        style={
          indeterminate
            ? undefined
            : {
                width: `${clampedValue}%`,
                minWidth,
              }
        }
      />
    </div>
  );
}
