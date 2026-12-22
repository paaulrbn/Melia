import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '../test/reactHooks';
import { coalesceLatest } from '../utils/coalesce';
import { watchReturns } from './useRefreshOnReturn';
import { useMovies } from './useMovies';

vi.mock('react', () => import('../test/reactHooks'));

const requests: string[] = [];
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string, args: { method: string; path: string }) => {
    if (command !== 'radarr_request') return undefined;
    requests.push(`${args.method} ${args.path}`);
    if (args.path.startsWith('/api/v3/queue')) return '{"records":[]}';
    if (args.method === 'POST') return '{"id":5,"tmdbId":1}';
    return args.path === '/api/v3/qualityprofile' ? '[{"id":2,"name":"HD"}]' : '[]';
  }),
}));

let windowTarget: EventTarget;
let documentTarget: EventTarget & { visibilityState: string };

beforeEach(() => {
  vi.useFakeTimers();
  requests.length = 0;
  windowTarget = new EventTarget();
  documentTarget = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('window', windowTarget);
  vi.stubGlobal('document', documentTarget);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('return to the window', () => {
  const comeBack = () => {
    windowTarget.dispatchEvent(new Event('focus'));
    documentTarget.dispatchEvent(new Event('visibilitychange'));
  };

  it('refreshes once per return, and every 5 minutes while visible', () => {
    const refresh = vi.fn();
    const stop = watchReturns(refresh);
    comeBack();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    comeBack();
    expect(refresh).toHaveBeenCalledTimes(2);

    documentTarget.visibilityState = 'hidden';
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(300_000);
    expect(refresh).toHaveBeenCalledTimes(2);
    documentTarget.visibilityState = 'visible';
    vi.advanceTimersByTime(300_000);
    expect(refresh).toHaveBeenCalledTimes(3);
    stop();
  });
});

describe('coalesceLatest', () => {
  it('runs once with the latest arguments, never twice at a time', async () => {
    const runs: number[] = [];
    let release: () => void = () => {};
    const call = coalesceLatest((value: number) => {
      runs.push(value);
      return new Promise<void>(resolve => (release = resolve));
    }, 300);

    call(1);
    await vi.advanceTimersByTimeAsync(200);
    call(2);
    await vi.advanceTimersByTimeAsync(100);
    expect(runs).toEqual([2]);

    call(3);
    call(4);
    await vi.advanceTimersByTimeAsync(1000);
    expect(runs).toEqual([2]);
    release();
    await vi.advanceTimersByTimeAsync(300);
    expect(runs).toEqual([2, 4]);
  });
});

describe('adding a movie', () => {
  it('leaves the search to the addition itself', async () => {
    const config = { RADARR_BASE_URL: 'https://radarr', RADARR_API_KEY: 'k' };
    const hook = renderHook(() => useMovies({ config, downloads: {} }));
    hook.current().openAddMovie({ tmdbId: 1, title: 'Heat', year: 1995 } as never);
    await vi.advanceTimersByTimeAsync(0);
    await hook.current().handleAddMovie(false);

    expect(requests.filter(request => request.startsWith('POST'))).toEqual(['POST /api/v3/movie']);
  });
});
