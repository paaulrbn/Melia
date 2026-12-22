import type { UnifiedQueueItem } from '../types';

/**
 * Episodes the server downloads as one thing (a season pack), by download: cancelling one of
 * them cancels them all.
 */
export function groupSharedDownloads(queue: readonly UnifiedQueueItem[]): Map<string, UnifiedQueueItem[]> {
  const groups = new Map<string, UnifiedQueueItem[]>();
  for (const item of queue) {
    if (item.mediaType !== 'episode' || !item.downloadId) continue;
    groups.set(item.downloadId, [...(groups.get(item.downloadId) ?? []), item]);
  }
  for (const [downloadId, items] of groups) {
    if (items.length < 2) groups.delete(downloadId);
  }
  return groups;
}

/** The one shared download among these episodes; null when there is none, or several to choose from. */
export function findOnlySharedDownload(
  items: readonly UnifiedQueueItem[],
  shared: ReadonlyMap<string, UnifiedQueueItem[]>
): UnifiedQueueItem[] | null {
  const ids = new Set(items.map(item => item.downloadId).filter(id => id !== undefined && shared.has(id)));
  if (ids.size !== 1) return null;
  const [downloadId] = ids;
  return shared.get(downloadId!) ?? null;
}

/** "saison 1, 10 épisodes", or the count alone when the download covers several seasons. */
export function describeSharedDownload(items: readonly UnifiedQueueItem[]): string {
  const seasons = new Set(items.map(item => item.seasonNumber));
  const [season] = seasons;
  const count = `${items.length} épisodes`;
  return seasons.size === 1 && season !== undefined ? `saison ${season}, ${count}` : count;
}
