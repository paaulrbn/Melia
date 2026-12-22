import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followSearch, type SearchCommandState } from './searchFollow';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function follow(episodeIds: number[]) {
  const server = { state: 'running' as SearchCommandState, queued: new Set<number>(), hidden: false, down: false };
  const result = vi.fn();
  void followSearch({
    episodeIds,
    readState: async () => {
      if (server.down) throw 'HTTP 503';
      return server.state;
    },
    readQueued: async () => server.queued,
    isPaused: () => server.hidden,
  }).then(result);
  return { server, result, wait: (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000) };
}

describe('followSearch', () => {
  it('waits for a slow search, then for the queue', async () => {
    const { server, result, wait } = follow([1, 2]);
    await wait(90);
    expect(result).not.toHaveBeenCalled();
    server.state = 'done';
    await wait(20);
    server.queued = new Set([1, 2]);
    await wait(3);
    expect(result).toHaveBeenCalledWith({ outcome: 'done', missing: [] });
  });

  it('reports the episodes that were not found, a while after the search', async () => {
    const { server, result, wait } = follow([1, 2]);
    server.state = 'done';
    server.queued = new Set([1]);
    await wait(30);
    expect(result).not.toHaveBeenCalled();
    await wait(30);
    expect(result).toHaveBeenCalledWith({ outcome: 'done', missing: [2] });
  });

  it('counts no time while the window is hidden', async () => {
    const { server, result, wait } = follow([1]);
    server.state = 'done';
    server.hidden = true;
    await wait(3600);
    expect(result).not.toHaveBeenCalled();
    server.hidden = false;
    server.queued = new Set([1]);
    await wait(3);
    expect(result).toHaveBeenCalledWith({ outcome: 'done', missing: [] });
  });

  it('stops on a failed search, and goes on when the server does not answer', async () => {
    const { server, result, wait } = follow([1]);
    server.down = true;
    await wait(60);
    expect(result).not.toHaveBeenCalled();
    server.down = false;
    server.state = 'failed';
    await wait(3);
    expect(result).toHaveBeenCalledWith({ outcome: 'failed', missing: [1] });
  });

  it('gives up in the end', async () => {
    const { result, wait } = follow([1]);
    await wait(601);
    expect(result).toHaveBeenCalledWith({ outcome: 'timeout', missing: [1] });
  });
});
