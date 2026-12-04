import type { ReactNode } from 'react';
import { Loader2, Plus } from 'lucide-react';
import type { LookupSeries, QualityProfile } from '../../types';
import { getImageUrl } from '../../utils/media';
import { formatSeasonCount, getSeriesStatusText } from '../../utils/series';
import { MediaDetailLayout, QualityPicker } from '../media/MediaDetailLayout';
import {
  DETAIL_ACTIONS_ADD,
  DETAIL_ADD,
  DETAIL_PLAY,
  DETAIL_PLAY_ICON,
  statusClasses,
} from '../media/mediaDetailClasses';

interface AddSeriesViewProps {
  readonly series: LookupSeries;
  readonly qualityProfiles: QualityProfile[];
  readonly selectedQuality: number | null;
  readonly setSelectedQuality: (id: number) => void;
  readonly isAdding: boolean;
  readonly error: string | null;
  /** Status banners of the series screen (server unreachable, failed action). */
  readonly notices?: ReactNode;
  readonly onAdd: () => void;
}

/**
 * Page of a series found by the search and not in the library yet: same layout as a
 * library series, with the quality and "Ajouter" in place of the play actions.
 */
export function AddSeriesView({
  series,
  qualityProfiles,
  selectedQuality,
  setSelectedQuality,
  isAdding,
  error,
  notices,
  onAdd,
}: Readonly<AddSeriesViewProps>) {
  const seasonCount = (series.seasons ?? []).filter(season => season.seasonNumber > 0).length;
  const statusText = getSeriesStatusText(series.status);

  let status = '';
  if (isAdding) status = 'Ajout en cours…';
  else if (error) status = `Ajout impossible : ${error}`;

  return (
    <MediaDetailLayout
      title={series.title}
      fanartUrl={getImageUrl(series, 'fanart')}
      posterUrl={getImageUrl(series, 'poster')}
      credit={series.network || undefined}
      facts={
        <>
          {series.year > 0 && <li>{series.year}</li>}
          {statusText && <li>{statusText}</li>}
          {seasonCount > 0 && <li>{formatSeasonCount(seasonCount)}</li>}
        </>
      }
      primary={
        <div className={DETAIL_ADD}>
          {/* Main action first, quality next to it at the same height */}
          <div className={DETAIL_ACTIONS_ADD}>
            <button
              type="button"
              className={DETAIL_PLAY}
              onClick={onAdd}
              disabled={isAdding || !selectedQuality}
              aria-busy={isAdding}
            >
              {isAdding ? (
                <Loader2 className={`${DETAIL_PLAY_ICON} animate-spin`} size={22} aria-hidden="true" />
              ) : (
                <Plus className={DETAIL_PLAY_ICON} size={22} aria-hidden="true" />
              )}
              Ajouter
            </button>
            {qualityProfiles.length > 0 && (
              <QualityPicker
                profiles={qualityProfiles}
                value={selectedQuality}
                onChange={setSelectedQuality}
                disabled={isAdding}
                large
              />
            )}
          </div>

          {/* Always in the DOM so progress and errors are announced when they appear */}
          <p className={statusClasses(!isAdding && Boolean(error))} role="status">
            {status}
          </p>
        </div>
      }
      notices={notices}
      overview={series.overview}
    />
  );
}
