/**
 * Groups calls made close together into one run with the latest arguments. The window starts
 * at the first call, so a steady stream cannot postpone the run, and runs never overlap.
 */
export function coalesceLatest<A extends unknown[]>(
  run: (...args: A) => Promise<void>,
  delayMs: number
): (...args: A) => void {
  let latest: A | null = null;
  let isScheduled = false;
  let isRunning = false;

  const schedule = () => {
    if (isScheduled || isRunning) return;
    isScheduled = true;
    setTimeout(async () => {
      isScheduled = false;
      const args = latest;
      if (!args) return;
      latest = null;
      isRunning = true;
      try {
        await run(...args);
      } catch {
        // The next call tries again
      } finally {
        isRunning = false;
        if (latest) schedule();
      }
    }, delayMs);
  };

  return (...args: A) => {
    latest = args;
    schedule();
  };
}
