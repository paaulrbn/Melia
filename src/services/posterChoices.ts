import { STORAGE_KEYS } from '../utils/constants';
import { groupSimilar, posterThumbnail } from '../utils/posterDedupe';
import { posterKey } from '../utils/posterOverrides';
import { fetchPosters, type PosterKind } from './tmdb';

const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

interface StoredChoices {
  readonly at: number;
  readonly paths: string[];
}

const cache = new Map<string, Promise<string[]>>();

function readStore(): Record<string, StoredChoices> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.POSTER_CHOICES) ?? '{}') as Record<string, StoredChoices>;
  } catch {
    return {};
  }
}

function readStored(key: string): string[] | null {
  const entry = readStore()[key];
  return entry && Date.now() - entry.at < MAX_AGE_MS ? entry.paths : null;
}

function store(key: string, paths: string[]) {
  const now = Date.now();
  const kept = Object.fromEntries(Object.entries(readStore()).filter(([, entry]) => now - entry.at < MAX_AGE_MS));
  kept[key] = { at: now, paths };
  try {
    localStorage.setItem(STORAGE_KEYS.POSTER_CHOICES, JSON.stringify(kept));
  } catch {
    // Storage full: the list is simply recomputed next time
  }
}

export function hasPosterChoices(kind: PosterKind, tmdbId: number): boolean {
  const key = posterKey(kind, tmdbId);
  return cache.has(key) || readStored(key) !== null;
}

/** TMDB paths of the posters worth offering: original language or English, one per look-alike group. */
export function loadPosterChoices(kind: PosterKind, tmdbId: number): Promise<string[]> {
  const key = posterKey(kind, tmdbId);
  let choices = cache.get(key);
  if (!choices) {
    const stored = readStored(key);
    choices = stored
      ? Promise.resolve(stored)
      : compute(kind, tmdbId).then(paths => {
          store(key, paths);
          return paths;
        });
    cache.set(key, choices);
    choices.catch(() => cache.delete(key));
  }
  return choices;
}

async function compute(kind: PosterKind, tmdbId: number): Promise<string[]> {
  const { posters, originalLanguage } = await fetchPosters(kind, tmdbId);
  const wanted = posters
    .filter(p => p.language === null || p.language === 'en' || p.language === originalLanguage)
    .sort((a, b) => b.votes - a.votes);
  const thumbnails = await Promise.all(wanted.map(p => posterThumbnail(p.path)));
  const thumbnailByPath = new Map(wanted.map((p, i) => [p.path, thumbnails[i]]));
  return groupSimilar(wanted, p => thumbnailByPath.get(p.path) ?? null).map(group => group[0].path);
}
