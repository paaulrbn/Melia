import { STORAGE_KEYS } from '../utils/constants';
import { groupSimilar, posterThumbnail } from '../utils/posterDedupe';
import { fetchMoviePosters } from './tmdb';

const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

interface StoredChoices {
  readonly at: number;
  readonly paths: string[];
}

const cache = new Map<number, Promise<string[]>>();

function readStore(): Record<string, StoredChoices> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.POSTER_CHOICES) ?? '{}') as Record<string, StoredChoices>;
  } catch {
    return {};
  }
}

function readStored(tmdbId: number): string[] | null {
  const entry = readStore()[tmdbId];
  return entry && Date.now() - entry.at < MAX_AGE_MS ? entry.paths : null;
}

function store(tmdbId: number, paths: string[]) {
  const now = Date.now();
  const kept = Object.fromEntries(Object.entries(readStore()).filter(([, entry]) => now - entry.at < MAX_AGE_MS));
  kept[tmdbId] = { at: now, paths };
  try {
    localStorage.setItem(STORAGE_KEYS.POSTER_CHOICES, JSON.stringify(kept));
  } catch {
    // Storage full: the list is simply recomputed next time
  }
}

export function hasPosterChoices(tmdbId: number): boolean {
  return cache.has(tmdbId) || readStored(tmdbId) !== null;
}

/** TMDB paths of the posters worth offering: original language or English, one per look-alike group. */
export function loadPosterChoices(tmdbId: number): Promise<string[]> {
  let choices = cache.get(tmdbId);
  if (!choices) {
    const stored = readStored(tmdbId);
    choices = stored
      ? Promise.resolve(stored)
      : compute(tmdbId).then(paths => {
          store(tmdbId, paths);
          return paths;
        });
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
