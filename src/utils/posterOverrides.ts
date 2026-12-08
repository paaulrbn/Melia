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

/** TMDB file path of the poster chosen for a movie, if any. */
export function getPosterOverride(tmdbId: number | undefined): string | null {
  if (!tmdbId) return null;
  return load()[tmdbId] ?? null;
}

/** Remembers the chosen poster (`null` goes back to the Radarr one) and tells the subscribers. */
export function setPosterOverride(tmdbId: number, path: string | null): void {
  const next = { ...load() };
  if (path) next[tmdbId] = path;
  else delete next[tmdbId];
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
