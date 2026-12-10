import { invokeSynced } from './runtime';

export interface TmdbPoster {
  /** TMDB file path, for example `/abc123.jpg` */
  path: string;
  /** ISO 639-1 code, or null for a poster without text */
  language: string | null;
  votes: number;
}

interface TmdbImagesResponse {
  posters?: { file_path: string; iso_639_1: string | null; vote_count?: number }[];
}

export interface MoviePosters {
  posters: TmdbPoster[];
  /** ISO 639-1 code of the original language */
  originalLanguage: string | null;
}

export type PosterKind = 'movie' | 'tv';

export async function fetchPosters(kind: PosterKind, tmdbId: number): Promise<MoviePosters> {
  const [images, details] = await Promise.all([
    invokeSynced<string>('tmdb_request', { path: `/${kind}/${tmdbId}/images` }),
    invokeSynced<string>('tmdb_request', { path: `/${kind}/${tmdbId}` }),
  ]);
  const data: TmdbImagesResponse = JSON.parse(images);
  const original: { original_language?: string } = JSON.parse(details);
  return {
    originalLanguage: original.original_language ?? null,
    posters: (data.posters ?? []).map(p => ({
      path: p.file_path,
      language: p.iso_639_1,
      votes: p.vote_count ?? 0,
    })),
  };
}

/** Grayscale thumbnail of a poster (via Rust: reading the pixels of a cross-origin image is refused). */
export async function fetchPosterThumbnail(path: string): Promise<ImageBitmap | null> {
  try {
    const base64 = await invokeSynced<string>('tmdb_thumbnail', { path });
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    return await createImageBitmap(new Blob([bytes]));
  } catch {
    return null;
  }
}

export function tmdbPosterUrl(path: string, size: 'w92' | 'w342' | 'w500'): string {
  return `https://image.tmdb.org/t/p/${size}${path}`;
}
