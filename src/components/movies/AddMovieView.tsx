import { useState, type ReactNode } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { LookupMovie, QualityProfile } from '../../types';
import { formatDuration } from '../../utils/formatters';
import { getImageUrl } from '../../utils/media';
import { Checkbox } from '../ui';
import { MediaDetailLayout, QualityPicker } from '../media/MediaDetailLayout';
import {
  DETAIL_ACTIONS_ADD,
  DETAIL_ADD,
  DETAIL_OPTION,
  DETAIL_PLAY,
  DETAIL_PLAY_ICON,
  statusClasses,
} from '../media/mediaDetailClasses';
import { LetterboxdLink } from './LetterboxdLink';

interface AddMovieViewProps {
  readonly movie: LookupMovie;
  readonly qualityProfiles: QualityProfile[];
  readonly selectedQuality: number | null;
  readonly setSelectedQuality: (id: number) => void;
  readonly isAdding: boolean;
  readonly error: string | null;
  /** Status banners of the movies screen (server unreachable, failed action). */
  readonly notices?: ReactNode;
  readonly onAdd: (autoDownload: boolean) => void;
}

/**
 * Page of a movie found by the search and not in the library yet: same layout as a
 * library movie, with the quality and "Ajouter" in place of the play actions.
 */
export function AddMovieView({
  movie,
  qualityProfiles,
  selectedQuality,
  setSelectedQuality,
  isAdding,
  error,
  notices,
  onAdd,
}: Readonly<AddMovieViewProps>) {
  const [autoDownload, setAutoDownload] = useState(false);

  let status = '';
  if (isAdding) status = 'Ajout en cours… Le serveur cherche le film.';
  else if (error) status = `Ajout impossible : ${error}`;

  return (
    <MediaDetailLayout
      title={movie.title}
      fanartUrl={getImageUrl(movie, 'fanart')}
      posterUrl={getImageUrl(movie, 'poster')}
      facts={
        <>
          {movie.year > 0 && <li>{movie.year}</li>}
          {movie.runtime ? <li>{formatDuration(movie.runtime)}</li> : null}
          <LetterboxdLink tmdbId={movie.tmdbId} />
        </>
      }
      primary={
        <div className={DETAIL_ADD}>
          {/* Main action first, quality next to it at the same height */}
          <div className={DETAIL_ACTIONS_ADD}>
            <button
              type="button"
              className={DETAIL_PLAY}
              onClick={() => onAdd(autoDownload)}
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

          <Checkbox
            checked={autoDownload}
            onChange={e => setAutoDownload(e.target.checked)}
            disabled={isAdding}
            label="Télécharger sur cet ordinateur dès qu’il est disponible sur le serveur"
            containerClassName={DETAIL_OPTION}
          />

          {/* Always in the DOM so progress and errors are announced when they appear */}
          <p className={statusClasses(!isAdding && Boolean(error))} role="status">
            {status}
          </p>
        </div>
      }
      notices={notices}
      overview={movie.overview}
    />
  );
}
