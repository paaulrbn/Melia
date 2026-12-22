import { useEffect } from 'react';

const PERIOD_MS = 5 * 60_000;
// One return to the window raises both "focus" and "visibilitychange"
const SAME_RETURN_MS = 1000;

/** Calls `refresh` once per return to the window, and every 5 minutes while it is visible. */
export function watchReturns(refresh: () => void): () => void {
  let lastReturn = -Infinity;

  const onReturn = () => {
    if (document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (now - lastReturn < SAME_RETURN_MS) return;
    lastReturn = now;
    refresh();
  };

  window.addEventListener('focus', onReturn);
  document.addEventListener('visibilitychange', onReturn);
  const interval = setInterval(() => {
    if (document.visibilityState === 'visible') refresh();
  }, PERIOD_MS);

  return () => {
    clearInterval(interval);
    window.removeEventListener('focus', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
  };
}

export function useRefreshOnReturn(refresh: () => void, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    return watchReturns(refresh);
  }, [refresh, enabled]);
}
