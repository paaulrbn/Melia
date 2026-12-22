/**
 * Enough of React to run a hook without a DOM. Use with
 * `vi.mock('react', () => import('../test/reactHooks'))`.
 */
let cells: unknown[] = [];
let index = 0;

function cell<T>(create: () => T): T {
  const at = index++;
  if (!(at in cells)) cells[at] = create();
  return cells[at] as T;
}

export function useState<T>(initial: T | (() => T)) {
  const state = cell(() => ({ value: typeof initial === 'function' ? (initial as () => T)() : initial }));
  const set = (next: T | ((prev: T) => T)) => {
    state.value = typeof next === 'function' ? (next as (prev: T) => T)(state.value) : next;
  };
  return [state.value, set] as const;
}

export function useRef<T>(initial: T) {
  return cell(() => ({ current: initial }));
}

export function useEffect(effect: () => unknown, deps?: unknown[]) {
  const last = cell(() => ({ deps: undefined as unknown[] | undefined }));
  const hasChanged = !deps || !last.deps || deps.some((dep, i) => !Object.is(dep, last.deps![i]));
  last.deps = deps;
  if (hasChanged) effect();
}

export const useLayoutEffect = useEffect;
export const useCallback = <T>(callback: T) => callback;
export const useMemo = <T>(compute: () => T) => compute();

/** Mounts a hook; `current()` renders it again and returns what it gives now. */
export function renderHook<T>(hook: () => T) {
  cells = [];
  const current = () => {
    index = 0;
    return hook();
  };
  current();
  return { current };
}
