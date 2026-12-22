import { describe, expect, it, vi } from 'vitest';
import type { DownloadInfo, Series } from '../types';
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

describe('scanned series', () => {
  const series = (id: number, title: string, year: number) => ({ id, title, year }) as Series;
  const who = [series(1, 'Doctor Who', 1963), series(2, 'Doctor Who (2005)', 2005)];

  async function scanFolder(folder: string, allSeries: Series[], existing: DownloadInfo[] = [], episode = 1) {
    scanned = [
      {
        series_folder: folder,
        season_number: 1,
        episode_number: episode,
        title: null,
        file_path: `/new/${folder}/e.mkv`,
        file_size: 1,
      },
    ];
    const known = Object.fromEntries(existing.map(entry => [entry.id, entry]));
    return Object.values(await syncScannedEpisodesWithDisk(allSeries, '/new', known))[0];
  }

  it.each([
    ['Star Wars - Andor (2022)', series(3, 'Star Wars: Andor', 2022)],
    ['What If..._ (2021)', series(4, 'What If...?', 2021)],
  ])('recognizes the folder %s', async (folder, show) => {
    expect(await scanFolder(folder, [show])).toMatchObject({ seriesId: show.id, title: show.title });
  });

  it('attaches a folder to the series of its year only', async () => {
    expect(await scanFolder('Doctor Who (2005)', who)).toMatchObject({ seriesId: 2 });
    const other = await scanFolder('Doctor Who (1996)', who);
    expect(other.seriesId).toBeUndefined();
    expect(other.title).toBe('Doctor Who (1996)');
  });

  it('never takes the entry of another series', async () => {
    const entry: DownloadInfo = { ...saved, title: 'Doctor Who', seriesId: 1, seasonNumber: 1, episodeNumber: 1 };
    expect(await scanFolder('Doctor Who (2005)', who, [entry])).toMatchObject({ id: 'episode-2-s1e1', mediaId: 0 });
    expect(await scanFolder('Doctor Who (1963)', who, [entry])).toMatchObject({ id: 'episode-7', mediaId: 7 });
  });

  it('keeps four-digit episode numbers', async () => {
    expect(await scanFolder('Doctor Who (2005)', who, [], 1234)).toMatchObject({
      episodeNumber: 1234,
      subTitle: 'S01E1234',
    });
  });

  it('does not double an interrupted download before the library is loaded', async () => {
    const entry: DownloadInfo = { ...saved, seriesId: 5, seasonNumber: 1, episodeNumber: 1 };
    expect(await scanFolder('Dark (2017)', [], [entry])).toBeUndefined();
  });
});
