import { useState, type ReactNode } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { useImageStatus } from '../../hooks/useImageStatus';
import type { QualityProfile } from '../../types';
import { Poster, TransferBar, type TransferState } from '../ui';
import {
  DETAIL_BACKDROP,
  DETAIL_HERO,
  DETAIL_HERO_INNER,
  DETAIL_INTRO,
  DETAIL_OVERVIEW,
  DETAIL_PAGE,
  DETAIL_POSTER,
  DETAIL_PRIMARY,
  DETAIL_SECTION,
  DETAIL_TITLE,
  DETAIL_WIDE,
  QUALITY_CHEVRON,
  QUALITY_LABEL,
  QUALITY_SELECT,
  QUALITY_TEXT,
  QUALITY_VALUE,
  TRANSFER,
  TRANSFER_ACTIONS,
  TRANSFER_DETAIL,
  TRANSFER_HEAD,
  TRANSFER_TEXT,
  TRANSFER_TITLE,
  bodyClasses,
  creditClasses,
  factsClasses,
  QUALITY,
} from './mediaDetailClasses';

interface QualityPickerProps {
  readonly profiles: QualityProfile[];
  readonly value: number | null | undefined;
  readonly onChange: (id: number) => void;
  readonly disabled?: boolean;
}

/**
 * Quality choice of a detail page: a glass capsule of the side actions' family, with
 * "Qualité" and the current value inside it. A real `<select>` lies over the capsule,
 * transparent, so the click opens the native macOS menu and screen readers get a
 * labelled list box.
 */
export function QualityPicker({
  profiles,
  value,
  onChange,
  disabled = false,
}: Readonly<QualityPickerProps>) {
  const current = profiles.find(qp => qp.id === value);

  return (
    <div className={QUALITY} data-disabled={disabled ? '' : undefined}>
      <span className={QUALITY_TEXT} aria-hidden="true">
        <span className={QUALITY_LABEL}>Qualité</span>
        <span className={QUALITY_VALUE}>{current?.name ?? 'Choisir'}</span>
      </span>
      <ChevronsUpDown className={QUALITY_CHEVRON} size={16} aria-hidden="true" />
      <select
        className={QUALITY_SELECT}
        aria-label="Qualité"
        value={current ? current.id : ''}
        onChange={e => onChange(Number(e.target.value))}
        disabled={disabled}
      >
        {!current && (
          <option value="" disabled>
            Choisir
          </option>
        )}
        {profiles.map(qp => (
          <option key={qp.id} value={qp.id}>
            {qp.name}
          </option>
        ))}
      </select>
    </div>
  );
}

interface TransferStatusProps {
  /** Prefix of the element ids (heading of the block) */
  readonly id: string;
  /** One strong line; it changes only with the state, so it is announced politely */
  readonly title: string;
  /** Figures in grey (sizes, speed, time left), spaced apart without separators */
  readonly details: readonly string[];
  /** Percentage, or null while waiting (sober indeterminate bar) */
  readonly progress: number | null;
  readonly state?: TransferState;
  /** Round glass buttons (pause, resume, cancel) */
  readonly actions?: ReactNode;
}

/**
 * Download in progress (on the server or on this computer), in the place of the actions
 * row: no plate, a title and its figures like the other states of the page, a thin bar
 * the row's width and the round buttons of the delete button's family.
 */
export function TransferStatus({
  id,
  title,
  details,
  progress,
  state = 'active',
  actions,
}: Readonly<TransferStatusProps>) {
  const titleId = `${id}-title`;

  return (
    <section className={TRANSFER} data-state={state} aria-labelledby={titleId}>
      <div className={TRANSFER_HEAD}>
        <div className={TRANSFER_TEXT}>
          <h3 className={TRANSFER_TITLE} id={titleId} aria-live="polite">
            {title}
          </h3>
          {details.length > 0 && (
            <p className={TRANSFER_DETAIL}>
              {details.map((detail, index) => (
                <span key={index}>{detail}</span>
              ))}
            </p>
          )}
        </div>
        {actions && <div className={TRANSFER_ACTIONS}>{actions}</div>}
      </div>
      <TransferBar value={progress} state={state} labelledBy={titleId} />
    </section>
  );
}

/** Heading of a detail page (movie or series): it takes the focus when the page opens. */
export const MEDIA_DETAIL_HEADING_ID = 'media-detail-title';

interface MediaDetailLayoutProps {
  readonly title: string;
  readonly fanartUrl: string | null;
  readonly posterUrl: string | null;
  /** Makes the poster a button (change of poster) */
  readonly onPosterClick?: () => void;
  /** Pointer or focus on the poster: the time to get ready for a click */
  readonly onPosterIntent?: () => void;
  /** Line between the title and the facts (director, network); nothing when absent. */
  readonly credit?: ReactNode;
  /** The credit is on its way: its line is kept empty, so nothing moves when it arrives */
  readonly isCreditLoading?: boolean;
  /** `<li>` items: year, duration, size… */
  readonly facts: ReactNode;
  /** Main action, or what stands in for it */
  readonly primary: ReactNode;
  /** Status banners of the screen, above the summary */
  readonly notices?: ReactNode;
  readonly overview?: string;
  /** Full-width content under the summary (the seasons and episodes of a series) */
  readonly sections?: ReactNode;
  /** Dialogs of the page (confirmations) */
  readonly children?: ReactNode;
}

/**
 * Detail page of a movie or a series, shown in the content area in place of the list: a
 * backdrop header with the poster, title, key facts and the main action, then the summary.
 * Shared by the page of a library item and the page that adds an item found by the search.
 */
export function MediaDetailLayout({
  title,
  fanartUrl,
  posterUrl,
  onPosterClick,
  onPosterIntent,
  credit,
  isCreditLoading = false,
  facts,
  primary,
  notices,
  overview,
  sections,
  children,
}: Readonly<MediaDetailLayoutProps>) {
  const backdropStatus = useImageStatus(fanartUrl);
  // The credit fades in only when it arrives after the page opened; known at once, it is
  // simply there
  const [wasCreditPending] = useState(isCreditLoading);

  return (
    <article className={DETAIL_PAGE} aria-labelledby={MEDIA_DETAIL_HEADING_ID}>
      <header className={DETAIL_HERO}>
        {fanartUrl && backdropStatus !== 'error' && (
          <div
            className={DETAIL_BACKDROP}
            data-status={backdropStatus}
            style={{ backgroundImage: `url(${fanartUrl})` }}
            aria-hidden="true"
          />
        )}

        <div className={DETAIL_HERO_INNER}>
          {posterUrl &&
            (onPosterClick ? (
              <button
                type="button"
                className="block flex-none cursor-pointer rounded-[12px] bg-transparent p-0 [border:none] detail-narrow:hidden"
                onClick={onPosterClick}
                onPointerEnter={onPosterIntent}
                onFocus={onPosterIntent}
                aria-label="Changer l’affiche"
              >
                <Poster className={DETAIL_POSTER} src={posterUrl} data-poster-anchor="" />
              </button>
            ) : (
              <Poster className={DETAIL_POSTER} src={posterUrl} />
            ))}
          <div className={DETAIL_INTRO}>
            <h2 className={DETAIL_TITLE} id={MEDIA_DETAIL_HEADING_ID} tabIndex={-1}>
              {title}
            </h2>
            {credit ? (
              <p className={creditClasses(wasCreditPending)}>{credit}</p>
            ) : (
              isCreditLoading && (
                <p className={creditClasses(false)} aria-hidden="true">
                  {' '}
                </p>
              )
            )}
            <ul className={factsClasses(Boolean(credit) || isCreditLoading)} aria-label="Informations">
              {facts}
            </ul>
            <div className={DETAIL_PRIMARY}>{primary}</div>
          </div>
        </div>
      </header>

      <div className={bodyClasses(Boolean(posterUrl))}>
        {notices}
        <section className={DETAIL_SECTION} aria-labelledby="media-detail-overview-title">
          {/* Heading for screen readers only: on screen, the text speaks for itself */}
          <h3 className="sr-only" id="media-detail-overview-title">
            Résumé
          </h3>
          <p className={DETAIL_OVERVIEW}>{overview || 'Aucun résumé disponible.'}</p>
        </section>
        {sections && <div className={DETAIL_WIDE}>{sections}</div>}
      </div>

      {children}
    </article>
  );
}
