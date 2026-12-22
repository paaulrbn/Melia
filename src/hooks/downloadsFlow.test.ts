import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadInfo, Episode, Movie, Series } from '../types';
import { renderHook } from '../test/reactHooks';
import { getResumePath, useDownloads } from './useDownloads';

vi.mock('react', () => import('../test/reactHooks'));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));

type Handler = (args: Record<string, unknown>) => unknown;
let handlers: Record<string, Handler> = {};
const calls: [string, Record<string, unknown>][] = [];
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string, args: Record<string, unknown>) => {
    calls.push([command, args]);
    return handlers[command]?.(args);
  }),
}));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

const movie = { id: 1, title: 'Heat', year: 1995, movieFile: { path: '/srv/Heat.mkv', size: 100 } } as Movie;
const LOCKED = 'Fichier ouvert dans une autre application';

const entry = (patch: Partial<DownloadInfo> = {}): DownloadInfo => ({
  id: 'movie-1',
  mediaType: 'movie',
  mediaId: 1,
  title: 'Heat',
  progress: 40,
  stats: '',
  status: 'paused',
  path: '/old/Heat (1995).mkv',
  ...patch,
});

function mount(...entries: DownloadInfo[]) {
  store.set('melia_downloads', JSON.stringify(Object.fromEntries(entries.map(e => [e.id, e]))));
  return renderHook(useDownloads);
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

/** A transfer that ends when the test says so. */
function pendingTransfer() {
  let fail: (reason: unknown) => void = () => {};
  handlers.download_video = () => new Promise((_, reject) => (fail = reject));
  return (code: string) => fail({ code, message: code });
}

beforeEach(() => {
  store.clear();
  calls.length = 0;
  handlers = { get_download_path: () => '/new/Heat (1995).mkv' };
});

describe('deleting a file that cannot be deleted', () => {
  const refuse = () => {
    throw LOCKED;
  };

  it('keeps the entry and says why, until dismissed or deleted', async () => {
    handlers.delete_file = refuse;
    const hook = mount(entry({ status: 'completed' }));
    await hook.current().handleDeleteDownload('movie-1');
    expect(hook.current().downloads['movie-1'].status).toBe('completed');
    expect(hook.current().deleteError).toBe(LOCKED);
    hook.current().clearDeleteError();
    expect(hook.current().deleteError).toBeNull();

    handlers.delete_file = () => undefined;
    await hook.current().handleDeleteDownload('movie-1');
    expect(hook.current().downloads).toEqual({});
  });

  it('still removes an entry whose file is outside the known folders', async () => {
    handlers.delete_file = refuse;
    handlers.check_file_exists = refuse;
    const hook = mount(entry({ status: 'completed' }));
    await hook.current().handleDeleteDownload('movie-1');
    expect(hook.current().downloads).toEqual({});
    expect(hook.current().deleteError).toBe(LOCKED);
  });

  it.each(['before', 'after'] as const)('pauses a cancelled transfer that ends %s the refusal', async when => {
    const fail = pendingTransfer();
    handlers.cancel_download = () => '/new/Heat (1995).mkv';
    handlers.delete_file = refuse;
    const hook = mount();
    const download = hook.current().handleDownloadMovie(movie, {});
    await settle();

    const deletion = hook.current().handleDeleteDownload('movie-1');
    if (when === 'before') fail('CANCELLED');
    await deletion;
    if (when === 'after') fail('CANCELLED');
    expect(await download).toBe(true);
    expect(hook.current().downloads['movie-1'].status).toBe('paused');

    // The mark is gone: a new transfer reports its end again
    const failAgain = pendingTransfer();
    const second = hook.current().handleDownloadMovie(movie, {});
    await settle();
    failAgain('CONNECTION_LOST');
    await second;
    expect(hook.current().downloads['movie-1'].status).toBe('error');
  });

  it('removes a cancelled transfer whose file is gone, whenever it ends', async () => {
    const fail = pendingTransfer();
    handlers.cancel_download = () => '/new/Heat (1995).mkv';
    const hook = mount();
    const download = hook.current().handleDownloadMovie(movie, {});
    await settle();
    await hook.current().handleDeleteDownload('movie-1');
    fail('PAUSED');
    await download;
    expect(hook.current().downloads).toEqual({});
  });
});

describe('resuming after a folder change', () => {
  it('only continues an interrupted download', () => {
    expect(getResumePath(entry())).toBe('/old/Heat (1995).mkv');
    expect(getResumePath(entry({ status: 'error' }))).toBe('/old/Heat (1995).mkv');
    expect(getResumePath(entry({ status: 'completed' }))).toBeNull();
    expect(getResumePath(undefined)).toBeNull();
  });

  it('sends the old file and keeps it until Rust names another', async () => {
    let finish: (path: string) => void = () => {};
    handlers.download_video = () => new Promise(resolve => (finish = resolve));
    const hook = mount(entry());
    const download = hook.current().handleDownloadMovie(movie, {});
    await settle();
    expect(calls.find(([command]) => command === 'download_video')?.[1].resumePath).toBe('/old/Heat (1995).mkv');
    expect(hook.current().downloads['movie-1'].path).toBe('/old/Heat (1995).mkv');
    finish('/new/Heat (1995).mkv');
    await download;
    expect(hook.current().downloads['movie-1'].path).toBe('/new/Heat (1995).mkv');
  });

  it('points to the new file when the partial one has another name', async () => {
    handlers.get_download_path = () => '/new/Heat (1995).mp4';
    const fail = pendingTransfer();
    const hook = mount(entry());
    const download = hook.current().handleDownloadMovie(movie, {});
    await settle();
    fail('CONNECTION_LOST');
    await download;
    expect(calls.find(([command]) => command === 'download_video')?.[1].resumePath).toBeNull();
    expect(hook.current().downloads['movie-1'].path).toBe('/new/Heat (1995).mp4');
  });

  it('sends the file of an episode entry removed under its old key', async () => {
    handlers.get_download_path = () => '/new/e.mkv';
    handlers.download_video = () => '/old/e.mkv';
    const hook = mount();
    const series = { id: 3, title: 'Dark', year: 2017 } as Series;
    const episode = { id: 9, seasonNumber: 1, episodeNumber: 1, episodeFile: { path: '/srv/e.mkv' } } as Episode;
    await hook.current().handleDownloadEpisode(series, episode, {}, '/old/e.mkv');
    expect(calls.find(([command]) => command === 'download_video')?.[1].resumePath).toBe('/old/e.mkv');
  });

  async function syncNewFolder(newSize: number, oldFileExists: boolean) {
    handlers.stat_downloads = () => [{ path: '/new/Heat (1995).mkv', size: newSize }];
    handlers.scan_local_episodes = () => [];
    handlers.check_file_exists = () => oldFileExists;
    const hook = mount(entry());
    vi.useFakeTimers();
    hook.current().syncWithDisk([movie], [], '/new');
    await vi.advanceTimersByTimeAsync(300);
    vi.useRealTimers();
    return hook.current().downloads['movie-1'];
  }

  it('is not moved to a partial file of the new folder', async () => {
    expect(await syncNewFolder(10, true)).toMatchObject({ path: '/old/Heat (1995).mkv', progress: 40 });
  });

  it('follows a complete file, or the only file left', async () => {
    expect(await syncNewFolder(100, true)).toMatchObject({ path: '/new/Heat (1995).mkv', status: 'completed' });
    expect(await syncNewFolder(10, false)).toMatchObject({ path: '/new/Heat (1995).mkv', progress: 10 });
  });
});
