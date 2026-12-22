import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '../test/reactHooks';
import { useSearch } from './useSearch';

vi.mock('react', () => import('../test/reactHooks'));

let isDown = false;
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string) => {
    if (!command.endsWith('_request')) return undefined;
    if (isDown) throw 'unreachable';
    return '[]';
  }),
}));

const configured = {
  RADARR_BASE_URL: 'https://radarr',
  RADARR_API_KEY: 'k',
  SONARR_BASE_URL: 'https://sonarr',
  SONARR_API_KEY: 'k',
};
const answer = () => vi.advanceTimersByTimeAsync(400);

beforeEach(() => {
  vi.useFakeTimers();
  isDown = true;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('failed search', () => {
  it('is told apart from no result, until a retry succeeds', async () => {
    const hook = renderHook(() => useSearch(configured));
    hook.current().handleSearch('heat');
    hook.current().handleSeriesSearch('dark');
    await answer();
    expect(hook.current()).toMatchObject({ hasSearchFailed: true, hasSeriesSearchFailed: true });

    isDown = false;
    hook.current().retrySearch();
    hook.current().retrySeriesSearch();
    expect(hook.current()).toMatchObject({ hasSearchFailed: false, isSearching: true });
    await answer();
    expect(hook.current()).toMatchObject({ hasSearchFailed: false, hasSeriesSearchFailed: false });
  });

  it('is forgotten by a new search and by clearing the field', async () => {
    const hook = renderHook(() => useSearch(configured));
    hook.current().handleSearch('heat');
    await answer();
    hook.current().handleSearch('heat 2');
    expect(hook.current().hasSearchFailed).toBe(false);
    await answer();
    hook.current().clearSearch();
    expect(hook.current().hasSearchFailed).toBe(false);
  });

  it('includes a server that is not configured', async () => {
    const hook = renderHook(() => useSearch({}));
    hook.current().handleSearch('heat');
    await answer();
    expect(hook.current()).toMatchObject({ hasSearchFailed: true, isSearching: false, searchResults: [] });
  });
});
