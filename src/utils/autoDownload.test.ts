import { describe, expect, it } from 'vitest';
import type { DownloadInfo, Movie } from '../types';
import { cancelledAutoDownloads, runAutoDownloads, type AutoDownloadContext } from './autoDownload';

const movie = { id: 1, hasFile: true, movieFile: { path: '/m/a.mkv', size: 1 } } as Movie;
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function context(download: AutoDownloadContext['download']) {
  const pending = new Set([1]);
  return {
    pending,
    inFlight: new Set<number>(),
    isDownloading: () => false,
    download,
    forget: (id: number) => void pending.delete(id),
  };
}

describe('runAutoDownloads', () => {
  it('keeps the movie pending while it downloads and starts it once', async () => {
    let starts = 0;
    let finish: (ok: boolean) => void = () => {};
    const ctx = context(() => {
      starts += 1;
      return new Promise<boolean>(resolve => (finish = resolve));
    });
    runAutoDownloads([movie], ctx);
    runAutoDownloads([movie], ctx);
    await settle();
    expect(starts).toBe(1);
    expect(ctx.pending.has(1)).toBe(true);
    finish(true);
    await settle();
    expect(ctx.pending.has(1)).toBe(false);
  });

  it('keeps a failed download pending, ready for another try', async () => {
    const ctx = context(async () => false);
    runAutoDownloads([movie], ctx);
    await settle();
    expect(ctx.pending.has(1)).toBe(true);
    expect(ctx.inFlight.size).toBe(0);
  });

  it('waits for the server file and leaves a running download alone', async () => {
    let starts = 0;
    const ctx = context(async () => ((starts += 1), true));
    runAutoDownloads([{ ...movie, hasFile: false }], ctx);
    runAutoDownloads([movie], { ...ctx, isDownloading: () => true });
    await settle();
    expect(starts).toBe(0);
  });
});

describe('cancelledAutoDownloads', () => {
  it('lists the pending movies whose entry was removed', () => {
    const info = {} as DownloadInfo;
    expect(cancelledAutoDownloads({ 'movie-1': info, 'movie-2': info }, {}, new Set([1, 3]))).toEqual([1]);
  });
});
