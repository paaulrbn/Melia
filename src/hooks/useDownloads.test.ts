import { describe, expect, it, vi } from 'vitest';
import type { DownloadInfo } from '../types';
import {
  applyDownloadComplete,
  applyDownloadProgress,
  applyDownloadStop,
  computeNextSyncedDownloads,
  getValidExistingKeys,
  parseSavedDownloads,
} from './useDownloads';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => false) }));

function entry(patch: Partial<DownloadInfo> = {}): DownloadInfo {
  return {
    id: 'movie-1',
    mediaType: 'movie',
    mediaId: 1,
    title: 'Heat',
    progress: 40,
    stats: '',
    status: 'downloading',
    path: '/dl/Heat.mkv',
    ...patch,
  };
}

const total = 50e9;

describe('applyDownloadProgress', () => {
  it('rounds down and never completes a download', () => {
    const almost = applyDownloadProgress({ 'movie-1': entry() }, { id: 'movie-1', total, downloaded: total * 0.9999 });
    expect(almost['movie-1']).toMatchObject({ progress: 99, status: 'downloading' });
    const all = applyDownloadProgress(almost, { id: 'movie-1', total, downloaded: total });
    expect(all['movie-1']).toMatchObject({ progress: 100, status: 'downloading' });
  });

  it.each(['paused', 'completed', 'error'] as const)('ignores a late event on a %s entry', status => {
    const prev = { 'movie-1': entry({ status }) };
    expect(applyDownloadProgress(prev, { id: 'movie-1', total, downloaded: 1 })).toBe(prev);
  });
});

describe('end of a download', () => {
  it('keeps the reason of a failure and drops it on success', () => {
    const failed = applyDownloadStop({ 'movie-1': entry() }, 'movie-1', false, 'Connexion perdue');
    expect(failed['movie-1']).toMatchObject({ status: 'error', error: 'Connexion perdue' });
    const done = applyDownloadComplete(failed, 'movie-1', '/dl/Heat.mkv');
    expect(done['movie-1'].status).toBe('completed');
    expect(done['movie-1'].error).toBeUndefined();
  });

  it('keeps the total size as the figure of a finished download', () => {
    const done = applyDownloadComplete({ 'movie-1': entry({ sizeStr: '1 Go / 2 Go' }) }, 'movie-1', '/dl/Heat.mkv');
    expect(done['movie-1'].stats).toBe('2 Go');
  });
});

describe('computeNextSyncedDownloads', () => {
  const disk = entry({ status: 'completed', progress: 100 });

  it('never overwrites a running download, under its key or another one with the same file', () => {
    const prev = { 'episode-3-s1e1': entry({ id: 'episode-3-s1e1', mediaType: 'episode' }) };
    const valid = new Set(Object.keys(prev));
    for (const key of ['episode-3-s1e1', 'episode-7']) {
      const next = computeNextSyncedDownloads(prev, { [key]: { ...disk, id: key } }, valid);
      expect(next).toBe(prev);
    }
  });

  it('keeps an interrupted download and its reason over a partial file', () => {
    const prev = { 'movie-1': entry({ status: 'error', error: 'Connexion perdue' }) };
    const partial = entry({ status: 'paused', progress: 41 });
    const next = computeNextSyncedDownloads(prev, { 'movie-1': partial }, new Set(['movie-1']));
    expect(next['movie-1']).toMatchObject({ status: 'error', error: 'Connexion perdue', progress: 41 });
    const done = computeNextSyncedDownloads(next, { 'movie-1': disk }, new Set(['movie-1']));
    expect(done['movie-1'].status).toBe('completed');
    expect(done['movie-1'].error).toBeUndefined();
  });
});

describe('saved downloads', () => {
  it('keeps an interrupted download whose file was never created', async () => {
    const downloads = { 'movie-1': entry({ status: 'error' }), 'movie-2': entry({ id: 'movie-2', status: 'completed' }) };
    expect([...(await getValidExistingKeys(downloads))]).toEqual(['movie-1']);
  });

  it('keeps the reason only on an interrupted entry', () => {
    const saved = parseSavedDownloads(
      JSON.stringify({
        'movie-1': entry({ status: 'error', error: 'Erreur HTTP: 404', path: undefined }),
        'movie-2': entry({ id: 'movie-2', error: 'old', path: undefined }),
      })
    );
    expect(saved['movie-1'].error).toBe('Erreur HTTP: 404');
    expect(saved['movie-2'].error).toBeUndefined();
  });
});
