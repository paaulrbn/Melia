export type SearchCommandState = 'running' | 'done' | 'failed';

/** An episode asked to the server and not in its queue yet, or that it could not find. */
export type EpisodeSearchState = 'searching' | 'not-found';

const STEP_MS = 3000;
// Between the end of the search and the queue, the download client still has to answer
const STEPS_AFTER_SEARCH = 15;
const MAX_STEPS = 200;

interface FollowSearchOptions {
  readonly episodeIds: readonly number[];
  readonly readState: () => Promise<SearchCommandState>;
  /** Episodes in the server queue right now. */
  readonly readQueued: () => Promise<ReadonlySet<number>>;
  /** Nothing is read, and no time is counted, while the window is hidden. */
  readonly isPaused: () => boolean;
}

export interface FollowSearchResult {
  readonly outcome: 'done' | 'failed' | 'timeout';
  /** Episodes that never came in the queue. */
  readonly missing: number[];
}

/** Follows a search until every episode is in the queue, or it is over and nothing more comes. */
export async function followSearch(options: FollowSearchOptions): Promise<FollowSearchResult> {
  const { episodeIds, readState, readQueued, isPaused } = options;
  let missing = [...episodeIds];
  let state: SearchCommandState = 'running';
  let stepsAfterSearch = 0;

  for (let step = 0; step < MAX_STEPS && missing.length > 0; ) {
    await new Promise(resolve => setTimeout(resolve, STEP_MS));
    if (isPaused()) continue;
    step++;

    // An unanswered request says nothing about the search: the next step asks again
    if (state === 'running') state = await readState().catch(() => 'running' as const);
    const queued = await readQueued();
    missing = missing.filter(id => !queued.has(id));

    if (state === 'failed') return { outcome: 'failed', missing };
    if (state === 'done' && ++stepsAfterSearch > STEPS_AFTER_SEARCH) return { outcome: 'done', missing };
  }
  return { outcome: missing.length > 0 ? 'timeout' : 'done', missing };
}
