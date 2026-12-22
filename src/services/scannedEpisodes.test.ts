import { describe, expect, it, vi } from 'vitest';
import type { DownloadInfo } from '../types';
import { syncScannedEpisodesWithDisk, type ScannedLocalEpisode } from './downloads';

let scanned: ScannedLocalEpisode[] = [];
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => scanned) }));

const file_path = '/dl/Dark (2017)/Season 01/Dark - S01E01.mkv';

function scan(expected_size?: number | null) {
  scanned = [
    { series_folder: 'Dark (2017)', season_number: 1, episode_number: 1, title: null, file_path, file_size: 400, expected_size },
  ];
}

const saved: DownloadInfo = {
  id: 'episode-7',
  mediaType: 'episode',
  mediaId: 7,
  title: 'Dark',
  progress: 40,
  stats: 'En pause',
  status: 'paused',
  path: file_path,
};

async function sync(existing?: DownloadInfo) {
  const result = await syncScannedEpisodesWithDisk([], '/dl', existing ? { [existing.id]: existing } : {});
  return Object.values(result)[0];
}

describe('syncScannedEpisodesWithDisk', () => {
  it('compares with the expected size when it is known', async () => {
    scan(1000);
    expect(await sync()).toMatchObject({ status: 'paused', progress: 40 });
    scan(400);
    expect(await sync(saved)).toMatchObject({ status: 'completed', progress: 100 });
  });

  it.each(['paused', 'error'] as const)('keeps a %s entry when the size is unknown', async status => {
    scan(null);
    expect(await sync({ ...saved, status })).toMatchObject({ status, progress: 40, stats: 'En pause' });
  });

  it('treats an unknown file as complete', async () => {
    scan();
    expect(await sync()).toMatchObject({ status: 'completed', progress: 100 });
  });
});
