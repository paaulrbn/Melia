import { useSyncExternalStore } from 'react';
import { getPosterOverridesSnapshot, subscribePosterOverrides } from '../utils/posterOverrides';

/** Re-renders the caller when a poster choice changes; `getImageUrl` then returns the new one. */
export function usePosterOverrides(): void {
  useSyncExternalStore(subscribePosterOverrides, getPosterOverridesSnapshot);
}
