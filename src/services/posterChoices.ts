import { groupSimilar, posterThumbnail } from '../utils/posterDedupe';
import { fetchMoviePosters } from './tmdb';

const cache = new Map<number, Promise<string[]>>();

export function hasPosterChoices(tmdbId: number): boolean {
  return cache.has(tmdbId);
}

/** TMDB paths of the posters worth offering: original language or English, one per look-alike group. */
export function loadPosterChoices(tmdbId: number): Promise<string[]> {
  let choices = cache.get(tmdbId);
  if (!choices) {
    choices = compute(tmdbId);
    cache.set(tmdbId, choices);
    choices.catch(() => cache.delete(tmdbId));
  }
  return choices;
}

async function compute(tmdbId: number): Promise<string[]> {
  const { posters, originalLanguage } = await fetchMoviePosters(tmdbId);
  const wanted = posters
    .filter(p => p.language === null || p.language === 'en' || p.language === originalLanguage)
    .sort((a, b) => b.votes - a.votes);
  const thumbnails = await Promise.all(wanted.map(p => posterThumbnail(p.path)));
  const thumbnailByPath = new Map(wanted.map((p, i) => [p.path, thumbnails[i]]));
  return groupSimilar(wanted, p => thumbnailByPath.get(p.path) ?? null).map(group => group[0].path);
}
