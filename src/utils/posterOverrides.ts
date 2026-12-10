import type { PosterKind } from '../services/tmdb';
import { STORAGE_KEYS } from './constants';

type Overrides = Record<string, string>;

const listeners = new Set<() => void>();
let overrides: Overrides | null = null;

function load(): Overrides {
  if (overrides) return overrides;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.POSTER_OVERRIDES) ?? '{}');
    overrides = parsed && typeof parsed === 'object' ? (parsed as Overrides) : {};
  } catch {
    overrides = {};
  }
  return overrides;
}

/** Movie ids stay bare numbers, as stored before series had a choice; a TV id would clash with them. */
export function posterKey(kind: PosterKind, tmdbId: number): string {
  return kind === 'movie' ? String(tmdbId) : `${kind}:${tmdbId}`;
}

/** TMDB file path of the poster chosen for a movie or a series, if any. */
export function getPosterOverride(tmdbId: number | undefined, kind: PosterKind = 'movie'): string | null {
  if (!tmdbId) return null;
  return load()[posterKey(kind, tmdbId)] ?? null;
}

/** Remembers the chosen poster (`null` goes back to the Radarr or Sonarr one) and tells the subscribers. */
export function setPosterOverride(tmdbId: number, path: string | null, kind: PosterKind = 'movie'): void {
  const next = { ...load() };
  const key = posterKey(kind, tmdbId);
  if (path) next[key] = path;
  else delete next[key];
  overrides = next;
  try {
    localStorage.setItem(STORAGE_KEYS.POSTER_OVERRIDES, JSON.stringify(next));
  } catch {
    // Storage unavailable: the choice only lasts until the app closes
  }
  listeners.forEach(listener => listener());
}

export function subscribePosterOverrides(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPosterOverridesSnapshot(): Overrides {
  return load();
}
