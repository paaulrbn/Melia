import { useCallback, useState } from 'react';
import { STORAGE_KEYS } from '../utils/constants';

export const BACKDROP_OPTIONS = [
  { value: 'none', label: 'Aucun' },
  { value: 'lightfall', label: 'Lightfall' },
  { value: 'prism', label: 'Prism' },
  { value: 'waves', label: 'Pattern Waves' },
] as const;

export type BackdropChoice = (typeof BACKDROP_OPTIONS)[number]['value'];

function readChoice(): BackdropChoice {
  const saved = localStorage.getItem(STORAGE_KEYS.BACKDROP);
  return BACKDROP_OPTIONS.find(option => option.value === saved)?.value ?? 'none';
}

export function useBackdrop() {
  const [backdrop, setBackdropState] = useState<BackdropChoice>(readChoice);
  const setBackdrop = useCallback((choice: BackdropChoice) => {
    localStorage.setItem(STORAGE_KEYS.BACKDROP, choice);
    setBackdropState(choice);
  }, []);
  return { backdrop, setBackdrop };
}
