import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchRadarrQueue } from './radarr';
import { fetchSonarrQueue, triggerSonarrSeasonSearch } from './sonarr';

const calls: { method: string; path: string; body: unknown }[] = [];
let responses: Record<string, unknown> = {};
let failing = '';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (_command: string, args: { method: string; path: string; body: string | null }) => {
    const call = { method: args.method, path: args.path, body: args.body ? JSON.parse(args.body) : null };
    calls.push(call);
    const request = `${call.method} ${call.path}`;
    if (request === failing) throw 'HTTP 500';
    return JSON.stringify(responses[request] ?? {});
  }),
}));

beforeEach(() => {
  calls.length = 0;
  failing = '';
  responses = {
    'GET /api/v3/series/3': {
      id: 3,
      title: 'Dark',
      monitored: false,
      seasons: [
        { seasonNumber: 1, monitored: false },
        { seasonNumber: 2, monitored: false },
      ],
    },
    'GET /api/v3/episode?seriesId=3': [
      { id: 11, seasonNumber: 1, monitored: false },
      { id: 12, seasonNumber: 1, monitored: true },
      { id: 21, seasonNumber: 2, monitored: false },
    ],
  };
});

describe('queues', () => {
  it('asks for the whole queue', async () => {
    await fetchRadarrQueue();
    await fetchSonarrQueue();
    expect(calls.map(call => call.path)).toEqual([
      '/api/v3/queue?page=1&pageSize=1000',
      '/api/v3/queue?page=1&pageSize=1000&includeSeries=true&includeEpisode=true',
    ]);
  });
});

describe('triggerSonarrSeasonSearch', () => {
  it('monitors the series, season and episodes before searching', async () => {
    await triggerSonarrSeasonSearch(3, 1);
    expect(calls.map(call => `${call.method} ${call.path}`)).toEqual([
      'GET /api/v3/series/3',
      'PUT /api/v3/series/3',
      'GET /api/v3/episode?seriesId=3',
      'PUT /api/v3/episode/monitor',
      'POST /api/v3/command',
    ]);
    expect(calls[1].body).toEqual({
      id: 3,
      title: 'Dark',
      monitored: true,
      seasons: [
        { seasonNumber: 1, monitored: true },
        { seasonNumber: 2, monitored: false },
      ],
    });
    expect(calls[3].body).toEqual({ episodeIds: [11], monitored: true });
    expect(calls[4].body).toEqual({ name: 'SeasonSearch', seriesId: 3, seasonNumber: 1 });
  });

  it('changes nothing when everything is already monitored', async () => {
    responses['GET /api/v3/series/3'] = { id: 3, monitored: true, seasons: [{ seasonNumber: 1, monitored: true }] };
    responses['GET /api/v3/episode?seriesId=3'] = [{ id: 12, seasonNumber: 1, monitored: true }];
    await triggerSonarrSeasonSearch(3, 1);
    expect(calls.map(call => call.method)).toEqual(['GET', 'GET', 'POST']);
  });

  it('does not search when monitoring fails', async () => {
    failing = 'PUT /api/v3/series/3';
    await expect(triggerSonarrSeasonSearch(3, 1)).rejects.toBeDefined();
    expect(calls.some(call => call.method === 'POST')).toBe(false);
  });
});
