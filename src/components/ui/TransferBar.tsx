export type TransferState = 'active' | 'paused' | 'error';

export interface TransferBarProps {
  /** Percentage, or null while waiting (a short segment sweeps the track) */
  readonly value: number | null;
  readonly state?: TransferState;
  /** Id of the element that names the transfer */
  readonly labelledBy?: string;
  readonly label?: string;
  readonly className?: string;
}

const TRACK = 'relative h-1 overflow-hidden rounded-pill bg-[rgb(255_255_255/0.16)]';

// Updates arrive every 1 to 3 s: a long ease-out glides from one to the next
const FILL =
  'h-full min-w-1 rounded-[inherit] ' +
  'motion-safe:[transition:width_900ms_var(--ease-out),background-color_var(--duration-quick)_var(--ease-out)]';

const FILL_COLORS: Record<TransferState, string> = {
  active: 'bg-fg',
  paused: 'bg-fg-tertiary',
  error: 'bg-danger',
};

// Waiting: a short soft segment sweeps the track; still and hidden under reduced motion
// (the "En attente" text says it)
const FILL_WAITING =
  'w-[30%] bg-[rgb(255_255_255/0.55)] motion-safe:animate-[ui-transfer-sweep_1.6s_ease-in-out_infinite] motion-reduce:invisible';

/**
 * Thin download bar (movie page, downloads page): white fill on a grey track, grey when
 * paused, red only on an error. Not a live region: read on demand, never announced at
 * each percent.
 */
export function TransferBar({ value, state = 'active', labelledBy, label, className = '' }: Readonly<TransferBarProps>) {
  const clamped = value === null ? null : Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div
      className={[TRACK, className].filter(Boolean).join(' ')}
      role="progressbar"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped ?? undefined}
      aria-valuetext={clamped === null ? 'En attente' : `${clamped} %`}
      data-state={state}
      data-indeterminate={clamped === null ? '' : undefined}
    >
      <div
        className={[FILL, clamped === null ? FILL_WAITING : FILL_COLORS[state]].join(' ')}
        style={clamped === null ? undefined : { width: `${clamped}%` }}
      />
    </div>
  );
}
