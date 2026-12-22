import { describe, expect, it } from 'vitest';
import type { UnifiedQueueItem } from '../types';
import { describeSharedDownload, findOnlySharedDownload, groupSharedDownloads } from './sharedDownloads';

const item = (id: number, downloadId?: string, seasonNumber = 1): UnifiedQueueItem => ({
  id: `sonarr-${id}`,
  mediaType: 'episode',
  mediaId: id,
  title: 'Dark',
  seasonNumber,
  episodeNumber: id,
  size: 1,
  sizeleft: 1,
  downloadId,
});

describe('shared downloads', () => {
  it('groups the episodes of a pack, not separate downloads', () => {
    const queue = [item(1, 'pack'), item(2, 'pack'), item(3, 'alone'), item(4), item(5)];
    const shared = groupSharedDownloads(queue);
    expect([...shared.keys()]).toEqual(['pack']);
    expect(findOnlySharedDownload(queue, shared)?.map(i => i.mediaId)).toEqual([1, 2]);
    expect(findOnlySharedDownload([item(3, 'alone')], shared)).toBeNull();
  });

  it('does not choose between two packs', () => {
    const queue = [item(1, 'a'), item(2, 'a'), item(3, 'b'), item(4, 'b')];
    expect(findOnlySharedDownload(queue, groupSharedDownloads(queue))).toBeNull();
  });

  it('says what a cancellation stops', () => {
    expect(describeSharedDownload([item(1, 'a'), item(2, 'a')])).toBe('saison 1, 2 épisodes');
    expect(describeSharedDownload([item(1, 'a'), item(2, 'a', 2)])).toBe('2 épisodes');
  });
});
