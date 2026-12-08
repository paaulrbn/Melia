import type { MouseEvent } from 'react';
import { DownloadInfo, LookupMovie, Movie, QueueRecord } from '../../types';
import { getImageUrl } from '../../utils/media';
import { preloadImage } from '../../utils/preloadImages';
import { prefetchMovieDirectors } from '../../hooks/useMovieDirectors';
import { usePosterOverrides } from '../../hooks/usePosterOverrides';
import { Play, Plus } from 'lucide-react';
import { Poster, ProgressBar } from '../ui';
import {
  MEDIA_ADD_HINT,
  MEDIA_CARD,
  MEDIA_OVERLAY,
  MEDIA_OVERLAY_TITLE,
  MEDIA_POSTER,
  MEDIA_STATUS,
  MEDIA_YEAR,
} from '../media/mediaListClasses';

interface MovieCardProps {
  readonly movie: Movie | LookupMovie;
  readonly download?: DownloadInfo;
  readonly queueItem?: QueueRecord;
  readonly isAddHint?: boolean;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function MovieCard({
  movie,
  download,
  queueItem,
  isAddHint = false,
  onClick,
}: Readonly<MovieCardProps>) {
  usePosterOverrides();
  const posterUrl = getImageUrl(movie, 'poster');

  // What the movie's page shows is asked for as soon as the poster is aimed at, so it is
  // ready when the page opens: the backdrop and the directors
  const prepareDetail = () => {
    preloadImage(getImageUrl(movie, 'fanart'));
    if ('id' in movie && typeof movie.id === 'number') prefetchMovieDirectors(movie.id);
  };

  // Calculate Radarr queue progress if applicable
  let serverProgress = 0;
  if (queueItem && queueItem.size > 0) {
    serverProgress = Math.round(((queueItem.size - queueItem.sizeleft) / queueItem.size) * 100);
  }

  return (
    <button
      type="button"
      className={MEDIA_CARD}
      // Library poster: found again to take back the focus when its detail page closes
      data-movie-id={'id' in movie ? movie.id : undefined}
      data-poster={posterUrl ?? undefined}
      onClick={onClick}
      onPointerEnter={prepareDetail}
      onFocus={prepareDetail}
    >
      {posterUrl && <Poster src={posterUrl} alt={movie.title} className={MEDIA_POSTER} />}
      <div className={MEDIA_OVERLAY}>
        <h3 className={MEDIA_OVERLAY_TITLE}>{movie.title}</h3>
        <span className={MEDIA_YEAR}>{movie.year}</span>

        {isAddHint && (
          <div className={MEDIA_ADD_HINT}>
            <Plus size={13} />
            <span>Ajouter</span>
          </div>
        )}

        {(download?.status === 'downloading' || download?.status === 'paused') && (
          <ProgressBar
            value={download.progress}
            isPaused={download.status === 'paused'}
            size="xs"
            style={{ marginTop: '8px' }}
          />
        )}

        {download?.status === 'completed' && (
          <div className={MEDIA_STATUS}>
            <Play size={12} fill="currentColor" />
            <span>Téléchargé</span>
          </div>
        )}

        {queueItem && (
          <>
            <ProgressBar
              value={serverProgress}
              variant="server"
              size="xs"
              style={{ marginTop: '8px' }}
            />
            <div className={MEDIA_STATUS}>
              En cours : {serverProgress}{' '}%
            </div>
          </>
        )}
      </div>
    </button>
  );
}
