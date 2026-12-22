import type { DownloadInfo, Movie } from '../types';

export interface AutoDownloadContext {
  /** Movies waiting to be downloaded on this computer (persisted). */
  readonly pending: ReadonlySet<number>;
  /** Downloads already started here, to never start one twice. */
  readonly inFlight: Set<number>;
  readonly isDownloading: (movieId: number) => boolean;
  /** Resolves to false when the download failed. */
  readonly download: (movie: Movie) => Promise<boolean> | void;
  readonly forget: (movieId: number) => void;
}

/**
 * Starts the pending movies that now have a file. A movie stays pending while it downloads, so
 * closing the app loses nothing, and leaves the list once finished, paused or cancelled.
 */
export function runAutoDownloads(movies: readonly Movie[], context: AutoDownloadContext): void {
  const { pending, inFlight, isDownloading, download, forget } = context;
  for (const movie of movies) {
    if (!pending.has(movie.id) || !movie.hasFile || !movie.movieFile) continue;
    if (inFlight.has(movie.id) || isDownloading(movie.id)) continue;

    inFlight.add(movie.id);
    void new Promise<boolean | void>(resolve => resolve(download(movie)))
      .then(result => {
        if (result !== false) forget(movie.id);
      })
      .catch(() => {
        // Stays pending: the next library refresh retries it
      })
      .finally(() => inFlight.delete(movie.id));
  }
}

/** Pending movies whose download entry was just removed: the user cancelled it. */
export function cancelledAutoDownloads(
  previous: Record<string, DownloadInfo>,
  next: Record<string, DownloadInfo>,
  pending: ReadonlySet<number>
): number[] {
  return Array.from(pending).filter(id => previous[`movie-${id}`] && !next[`movie-${id}`]);
}
