import { useId, type ReactNode } from 'react';
import { Film, Tv } from 'lucide-react';
import { Poster, TransferBar, type TransferState } from '../ui';
import {
  DL_ACTION,
  DL_ACTION_DESTRUCTIVE,
  DL_ACTIONS,
  DL_BAR,
  DL_DESCRIPTION,
  DL_DETAIL,
  DL_STATUS,
  DL_STATUS_ERROR,
  DL_SUBTITLE,
  DL_TEXT,
  DL_THUMB,
  DL_THUMB_ICON,
  DL_THUMB_IMG,
  DL_TITLE_TEXT,
  rowClasses,
  titleClasses,
} from './downloadClasses';

interface DownloadThumbProps {
  readonly src: string | null;
  readonly kind: 'movie' | 'series';
}

/** Small poster; the icon stays behind while it loads, or when there is none. */
export function DownloadThumb({ src, kind }: Readonly<DownloadThumbProps>) {
  const Icon = kind === 'series' ? Tv : Film;
  return (
    <span className={DL_THUMB} aria-hidden="true">
      <Icon className={DL_THUMB_ICON} size={18} />
      {src && <Poster className={DL_THUMB_IMG} src={src} />}
    </span>
  );
}

interface DownloadActionProps {
  readonly label: string;
  readonly icon: ReactNode;
  readonly onClick: () => void;
  /** Cancel, delete: red only under the pointer */
  readonly destructive?: boolean;
  /** Action running: the button stays, dimmed, and ignores clicks */
  readonly busy?: boolean;
}

/** Round glass button of a row (pause, resume, cancel, delete), named for screen readers. */
export function DownloadAction({
  label,
  icon,
  onClick,
  destructive = false,
  busy = false,
}: Readonly<DownloadActionProps>) {
  return (
    <button
      type="button"
      className={destructive ? DL_ACTION_DESTRUCTIVE : DL_ACTION}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={busy}
    >
      {icon}
    </button>
  );
}

export interface DownloadRowProps {
  readonly title: string;
  /** Summary under the title, cut after two lines */
  readonly description?: string;
  /** Line under the title, a little lighter than it ("S01E01 Celebration") */
  readonly subtitle?: string;
  /** State word before the figures ("En pause", "Interrompu", "En attente") */
  readonly status?: string;
  /** Small icon before the state word */
  readonly statusIcon?: ReactNode;
  /** Toned down: the thing is not there yet (an episode missing from the server) */
  readonly dimmed?: boolean;
  /** Grey figures under the title, spaced apart without separators */
  readonly details?: readonly ReactNode[];
  /** Percentage, null while waiting, undefined for no bar (finished) */
  readonly progress?: number | null;
  readonly state?: TransferState;
  /** Poster column; nothing for an episode (it aligns with the series title instead) */
  readonly leading?: ReactNode;
  readonly actions?: ReactNode;
  /** Whole row opens the movie page; receives the element that takes the focus back */
  readonly onOpen?: (trigger: HTMLElement) => void;
  readonly openLabel?: string;
  /** Accessible name of the open button when the title alone is not enough ("Lancer Pilote") */
  readonly openAccessibleName?: string;
  /** Lets the app find the row again to give it the focus back */
  readonly movieId?: number;
  readonly seriesId?: number;
  readonly variant?: 'item' | 'episode';
}

/**
 * One download: poster, title, figures and thin bar, actions at the trailing edge.
 * When it opens a page, the title is a button stretched over the whole row; the actions
 * sit above it and stay separate tab stops.
 */
export function DownloadRow({
  title,
  description,
  subtitle,
  status,
  statusIcon,
  dimmed = false,
  details = [],
  progress,
  state = 'active',
  leading,
  actions,
  onOpen,
  openLabel,
  openAccessibleName,
  movieId,
  seriesId,
  variant = 'item',
}: Readonly<DownloadRowProps>) {
  const titleId = useId();
  const subtitleId = useId();
  const detailId = useId();
  const isEpisode = variant === 'episode';
  const visibleDetails = [
    status ? (
      <span className={state === 'error' ? `${DL_STATUS} ${DL_STATUS_ERROR}` : DL_STATUS} key="status">
        {statusIcon}
        {status}
      </span>
    ) : null,
    ...details,
  ].filter(Boolean);
  const describedBy = [subtitle ? subtitleId : null, visibleDetails.length > 0 ? detailId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rowClasses(Boolean(onOpen), isEpisode, dimmed)} data-state={state}>
      {leading}
      <div className={DL_TEXT}>
        {onOpen ? (
          <button
            type="button"
            className={titleClasses(isEpisode, dimmed, true)}
            id={titleId}
            onClick={event => onOpen(event.currentTarget)}
            data-movie-id={movieId}
            data-series-id={seriesId}
            aria-describedby={describedBy || undefined}
            title={openLabel}
            aria-label={openAccessibleName}
          >
            <span className={DL_TITLE_TEXT}>{title}</span>
          </button>
        ) : (
          <p className={titleClasses(isEpisode, dimmed, false)} id={titleId}>
            <span className={DL_TITLE_TEXT}>{title}</span>
          </p>
        )}
        {subtitle && (
          <p className={DL_SUBTITLE} id={subtitleId}>
            {subtitle}
          </p>
        )}
        {description && <p className={DL_DESCRIPTION}>{description}</p>}
        {visibleDetails.length > 0 && (
          <p className={DL_DETAIL} id={detailId}>
            {visibleDetails.map((detail, index) =>
              typeof detail === 'string' ? <span key={index}>{detail}</span> : detail
            )}
          </p>
        )}
        {progress !== undefined && (
          <TransferBar className={DL_BAR} value={progress} state={state} labelledBy={titleId} />
        )}
      </div>
      {actions && <div className={DL_ACTIONS}>{actions}</div>}
    </div>
  );
}
