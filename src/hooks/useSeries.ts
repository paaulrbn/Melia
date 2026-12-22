import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Config, DownloadInfo, Episode, LookupSeries, QualityProfile, Series, UnifiedQueueItem } from '../types';
import { normalizeRootFolder } from '../utils/formatters';
import { getImageUrl } from '../utils/media';
import { followSearch, type EpisodeSearchState } from '../utils/searchFollow';
import { useAdaptivePolling } from './useAdaptivePolling';
import { usePreloadImages } from './usePreloadImages';
import { useRefreshOnReturn } from './useRefreshOnReturn';
import {
  fetchSonarrSeries,
  fetchSonarrSeriesDetail,
  fetchSonarrEpisodes,
  fetchSonarrEpisodeFiles,
  fetchSonarrQualityProfiles,
  fetchSonarrRootFolders,
  addSonarrSeries,
  triggerSonarrEpisodeSearch,
  triggerSonarrSeasonSearch,
  deleteSonarrSeries,
  deleteSonarrEpisodeFile,
  deleteSonarrQueueItem,
  fetchSonarrQueue,
  fetchSonarrCommandState,
} from '../services/sonarr';

interface UseSeriesProps {
  config: Config;
  downloads: Record<string, DownloadInfo>;
}

function stripTrailingSlashes(path: string): string {
  let trimmed = path.trim().toLowerCase();
  while (trimmed.endsWith('/') || trimmed.endsWith('\\')) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed;
}

function readErrorMessage(raw: unknown): string {
  return typeof raw === 'string' ? raw : (raw as Error)?.message || 'Erreur inconnue';
}

async function resolveSonarrRootFolder(configuredRoot: string): Promise<string> {
  let cleanRoot = normalizeRootFolder(configuredRoot, '/tv');

  try {
    const rootFolders = await fetchSonarrRootFolders();
    if (rootFolders && rootFolders.length > 0) {
      const matched = rootFolders.find(rf => {
        const rfPath = stripTrailingSlashes(rf.path);
        const candidate = cleanRoot.toLowerCase();
        return rfPath === candidate || rfPath.endsWith(candidate) || candidate.endsWith(rfPath);
      });
      if (matched) {
        cleanRoot = matched.path;
      } else if (!cleanRoot || cleanRoot === '/tv') {
        cleanRoot = rootFolders[0].path;
      }
    }
  } catch {
    // Sonarr root folders query failed; fallback to cleanRoot
  }

  return cleanRoot || '/tv';
}

function parseSonarrErrorMessage(error: unknown): string {
  let msg = "Erreur lors de l'ajout de la série";
  if (typeof error === 'object' && error && 'message' in error) {
    msg = String((error as { message: unknown }).message);
  } else if (typeof error === 'string') {
    msg = error;
  }

  const startIdx = msg.indexOf('[');
  const endIdx = msg.lastIndexOf(']');
  if (startIdx !== -1 && endIdx > startIdx) {
    try {
      const jsonStr = msg.slice(startIdx, endIdx + 1);
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed) && parsed[0]?.errorMessage) {
        return parsed.map((p: { errorMessage?: string }) => p.errorMessage).join(', ');
      }
    } catch {
      // Ignored: fallback to original message if JSON parsing fails
    }
  }

  return msg;
}

export function useSeries({ config, downloads }: UseSeriesProps) {
  const [series, setSeries] = useState<Series[]>([]);
  const [selectedSeries, setSelectedSeries] = useState<Series | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Tells an empty library apart from one that is still loading
  const [hasLoaded, setHasLoaded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Lazy-loaded episodes cache: seriesId -> Episode[]
  const [episodesCache, setEpisodesCache] = useState<Record<number, Episode[]>>({});
  // One entry per request in flight: a late answer for a series never ends another's loading
  const [loadingSeriesIds, setLoadingSeriesIds] = useState<number[]>([]);
  const isLoadingEpisodes = selectedSeries !== null && loadingSeriesIds.includes(selectedSeries.id);
  // Latest request per series: an older answer must not overwrite a newer one
  const episodeRequestsRef = useRef<Map<number, number>>(new Map());

  // Sonarr real-time queue
  const [sonarrQueue, setSonarrQueue] = useState<UnifiedQueueItem[]>([]);
  const prevQueueKeysRef = useRef<Set<string>>(new Set());
  const queuedEpisodeIdsRef = useRef<Set<number>>(new Set());
  const [episodeSearches, setEpisodeSearches] = useState<Record<number, EpisodeSearchState>>({});

  // Add series state
  const [addingSeries, setAddingSeries] = useState<LookupSeries | null>(null);
  const [qualityProfiles, setQualityProfiles] = useState<QualityProfile[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number | null>(null);
  const [isAddingSeries, setIsAddingSeries] = useState(false);
  const [addSeriesError, setAddSeriesError] = useState<string | null>(null);

  const sonarrUrl = config['SONARR_BASE_URL'];
  const sonarrKey = config['SONARR_API_KEY'];

  // Fetch all series (lightweight list with statistics)
  const loadSeries = useCallback(async (cfg?: Config) => {
    const baseUrl = cfg?.['SONARR_BASE_URL'] || sonarrUrl;
    const apiKey = cfg?.['SONARR_API_KEY'] || sonarrKey;
    if (!baseUrl || !apiKey) return;

    try {
      const data = await fetchSonarrSeries();
      setSeries(data);
      setHasLoaded(true);
      setLoadError(null);
    } catch (e: unknown) {
      setLoadError(readErrorMessage(e));
    }
  }, [sonarrUrl, sonarrKey]);

  // Load episodes for a specific series with cache
  const loadSeriesEpisodes = useCallback(async (seriesId: number, forceRefresh = false): Promise<Episode[]> => {
    // An empty list is not kept: a series just added has no episodes until Sonarr has read it
    if (!forceRefresh && episodesCache[seriesId]?.length) {
      return episodesCache[seriesId];
    }

    if (!sonarrUrl || !sonarrKey) return [];

    const request = (episodeRequestsRef.current.get(seriesId) ?? 0) + 1;
    episodeRequestsRef.current.set(seriesId, request);
    setLoadingSeriesIds(prev => [...prev, seriesId]);
    try {
      const [episodes, files] = await Promise.all([
        fetchSonarrEpisodes(seriesId),
        fetchSonarrEpisodeFiles(seriesId),
      ]);

      const filesMap = new Map(files.map(f => [f.id, f]));
      const enrichedEpisodes = episodes.map(ep => ({
        ...ep,
        episodeFile: ep.episodeFileId ? filesMap.get(ep.episodeFileId) : undefined,
      }));

      if (episodeRequestsRef.current.get(seriesId) === request) {
        setEpisodesCache(prev => ({ ...prev, [seriesId]: enrichedEpisodes }));
      }
      return enrichedEpisodes;
    } catch {
      // Failed to load episodes from Sonarr; the cache is kept
      return [];
    } finally {
      setLoadingSeriesIds(prev => {
        const index = prev.indexOf(seriesId);
        return index === -1 ? prev : prev.filter((_, i) => i !== index);
      });
    }
  }, [sonarrUrl, sonarrKey, episodesCache]);

  // Episodes asked for ahead of time (poster aimed at): one request per series at a time,
  // and no loading state, the page is not open yet
  const prefetchingRef = useRef<Set<number>>(new Set());
  const prefetchSeriesEpisodes = useCallback(
    (seriesId: number) => {
      if (!sonarrUrl || !sonarrKey) return;
      if (episodesCache[seriesId]?.length || prefetchingRef.current.has(seriesId)) return;
      prefetchingRef.current.add(seriesId);
      Promise.all([fetchSonarrEpisodes(seriesId), fetchSonarrEpisodeFiles(seriesId)])
        .then(([episodes, files]) => {
          const filesMap = new Map(files.map(f => [f.id, f]));
          const enriched = episodes.map(ep => ({
            ...ep,
            episodeFile: ep.episodeFileId ? filesMap.get(ep.episodeFileId) : undefined,
          }));
          if (enriched.length > 0) {
            setEpisodesCache(prev => (prev[seriesId]?.length ? prev : { ...prev, [seriesId]: enriched }));
          }
        })
        .catch(() => {
          // The page loads them when it opens
        })
        .finally(() => prefetchingRef.current.delete(seriesId));
    },
    [sonarrUrl, sonarrKey, episodesCache]
  );

  // Select a series (triggers lazy episode loading)
  const selectSeries = useCallback(async (s: Series | null) => {
    setSelectedSeries(s);
    if (s) {
      // The cache is on screen at once; the server is asked again, it may have changed since
      await loadSeriesEpisodes(s.id, true);
      // Also, refresh series detail in background to update stats
      if (sonarrUrl && sonarrKey) {
        try {
          const updated = await fetchSonarrSeriesDetail(s.id);
          setSelectedSeries(prev => (prev?.id === s.id ? updated : prev));
          setSeries(prev => prev.map(item => (item.id === s.id ? updated : item)));
        } catch {
          // Failed to refresh series detail; ignore
        }
      }
    }
  }, [loadSeriesEpisodes, sonarrUrl, sonarrKey]);

  // Polling queue from Sonarr
  const pollQueue = useCallback(async (): Promise<boolean> => {
    if (!sonarrUrl || !sonarrKey) return false;

    try {
      const queueList = await fetchSonarrQueue();
      setSonarrQueue(queueList);
      const queuedIds = new Set(queueList.map(item => item.mediaId));
      queuedEpisodeIdsRef.current = queuedIds;
      setEpisodeSearches(prev => {
        const left = Object.entries(prev).filter(([id]) => !queuedIds.has(Number(id)));
        return left.length === Object.keys(prev).length ? prev : Object.fromEntries(left);
      });
      setLoadError(null);

      const currentKeys = new Set(queueList.map(item => item.id));
      const prevKeys = prevQueueKeysRef.current;
      const downloadFinished = Array.from(prevKeys).some(k => !currentKeys.has(k));

      if (downloadFinished && prevKeys.size > 0) {
        await loadSeries();
        if (selectedSeries) {
          await loadSeriesEpisodes(selectedSeries.id, true);
        }
      }
      prevQueueKeysRef.current = currentKeys;
      return queueList.length > 0;
    } catch (e: unknown) {
      setLoadError(readErrorMessage(e));
      return false;
    }
  }, [sonarrUrl, sonarrKey, loadSeries, selectedSeries, loadSeriesEpisodes]);

  // Initial load and config change
  useEffect(() => {
    void loadSeries();
  }, [loadSeries]);

  // Adaptive Sonarr queue polling
  useAdaptivePolling(pollQueue, !!(sonarrUrl && sonarrKey));

  const refreshLibrary = useCallback(() => void loadSeries(), [loadSeries]);
  useRefreshOnReturn(refreshLibrary, Boolean(sonarrUrl && sonarrKey));

  // Series shown on the add page right now: an addition that ends after the page changed
  // must not close or report on another series' page
  const addingSeriesRef = useRef<LookupSeries | null>(null);

  const openAddSeries = useCallback(async (lookupSeries: LookupSeries) => {
    addingSeriesRef.current = lookupSeries;
    setAddingSeries(lookupSeries);
    setIsAddingSeries(false);
    setAddSeriesError(null);
    setSelectedQuality(null);

    if (sonarrUrl && sonarrKey) {
      try {
        const profiles = await fetchSonarrQualityProfiles();
        setQualityProfiles(profiles);
        if (profiles.length > 0) {
          setSelectedQuality(profiles[0].id);
        }
      } catch {
        // Failed to load quality profiles; reset list
        setQualityProfiles([]);
      }
    }
  }, [sonarrUrl, sonarrKey]);

  const closeAddSeries = useCallback(() => {
    addingSeriesRef.current = null;
    setAddingSeries(null);
    setAddSeriesError(null);
    setIsAddingSeries(false);
  }, []);

  /** Resolves to the series created in Sonarr, or null when the addition failed. */
  const handleAddSeries = useCallback(async (): Promise<Series | null> => {
    if (!addingSeries || !sonarrUrl || !sonarrKey) return null;
    const target = addingSeries;
    const isStillShown = () => addingSeriesRef.current === target;

    setIsAddingSeries(true);
    setAddSeriesError(null);

    try {
      const cleanRoot = await resolveSonarrRootFolder(config['SONARR_ROOT_FOLDER']);

      const created = await addSonarrSeries({
        rootFolder: cleanRoot,
        tvdbId: target.tvdbId,
        title: target.title,
        year: target.year,
        qualityProfileId: selectedQuality || (qualityProfiles[0]?.id ?? 1),
        seasons: (target.seasons || []).map(s => ({
          seasonNumber: s.seasonNumber,
          monitored: false,
        })),
      });

      await loadSeries();
      if (isStillShown()) closeAddSeries();
      return created?.id ? created : null;
    } catch (e: unknown) {
      if (isStillShown()) setAddSeriesError(parseSonarrErrorMessage(e));
      return null;
    } finally {
      if (isStillShown()) setIsAddingSeries(false);
    }
  }, [addingSeries, sonarrUrl, sonarrKey, config, selectedQuality, qualityProfiles, loadSeries, closeAddSeries]);

  const handleDeleteSeries = useCallback(async (seriesId: number) => {
    if (!sonarrUrl || !sonarrKey) return;
    try {
      await deleteSonarrSeries(seriesId);
      setSeries(prev => prev.filter(s => s.id !== seriesId));
      setSelectedSeries(null);
      setEpisodesCache(prev => {
        const next = { ...prev };
        delete next[seriesId];
        return next;
      });
    } catch (e: unknown) {
      setActionError(`Suppression impossible : ${readErrorMessage(e)}`);
    }
  }, [sonarrUrl, sonarrKey]);

  const handleDeleteEpisodeFile = useCallback(async (seriesId: number, episodeFileId: number) => {
    if (!sonarrUrl || !sonarrKey) return;
    try {
      await deleteSonarrEpisodeFile(episodeFileId);
      await loadSeriesEpisodes(seriesId, true);
      const updated = await fetchSonarrSeriesDetail(seriesId);
      setSelectedSeries(prev => (prev?.id === seriesId ? updated : prev));
      setSeries(prev => prev.map(item => (item.id === seriesId ? updated : item)));
    } catch (e: unknown) {
      setActionError(`Suppression du fichier impossible : ${readErrorMessage(e)}`);
    }
  }, [sonarrUrl, sonarrKey, loadSeriesEpisodes]);

  const handleCancelQueueItem = useCallback(async (queueId: number) => {
    if (!sonarrUrl || !sonarrKey) return;
    try {
      await deleteSonarrQueueItem(queueId);
      await pollQueue();
    } catch (e: unknown) {
      setActionError(`Annulation impossible : ${readErrorMessage(e)}`);
    }
  }, [sonarrUrl, sonarrKey, pollQueue]);

  const findInLibrary = useCallback((tvdbId: number) => {
    return series.find(s => s.tvdbId === tvdbId);
  }, [series]);

  // Series downloaded locally (at least 1 episode downloaded on disk)
  const localSeriesIds = useMemo(() => {
    const ids = new Set<number>();
    Object.values(downloads).forEach(dl => {
      if (dl.mediaType === 'episode' && dl.seriesId && dl.status === 'completed') {
        ids.add(dl.seriesId);
      }
    });
    return ids;
  }, [downloads]);

  const localSeries = useMemo(() => {
    return series.filter(s => localSeriesIds.has(s.id));
  }, [series, localSeriesIds]);

  // Series on server with files available
  const serverSeries = useMemo(() => {
    return series.filter(s => {
      const epFileCount = s.statistics?.episodeFileCount ?? 0;
      return epFileCount > 0;
    });
  }, [series]);

  // Series with 0 files on server yet
  const unavailableSeries = useMemo(() => {
    return series.filter(s => {
      const epFileCount = s.statistics?.episodeFileCount ?? 0;
      return epFileCount === 0;
    });
  }, [series]);

  // Warm up the grid posters in display order, so they are decoded before they are scrolled to
  const posterUrls = useMemo(
    () => [...localSeries, ...serverSeries, ...unavailableSeries].map(s => getImageUrl(s, 'poster')),
    [localSeries, serverSeries, unavailableSeries]
  );
  usePreloadImages(posterUrls);

  const selectedSeriesEpisodes = useMemo(() => {
    if (!selectedSeries) return [];
    return episodesCache[selectedSeries.id] || [];
  }, [selectedSeries, episodesCache]);

  const pollQueueRef = useRef(pollQueue);
  pollQueueRef.current = pollQueue;

  const setSearchState = useCallback((episodeIds: readonly number[], state: EpisodeSearchState | null) => {
    setEpisodeSearches(prev => {
      const next = { ...prev };
      episodeIds.forEach(id => {
        if (state) next[id] = state;
        else delete next[id];
      });
      return next;
    });
  }, []);

  /** Shows the episodes as searched until they are in the queue, or the server gave up. */
  const followEpisodes = useCallback(
    async (commandId: number, episodeIds: readonly number[]) => {
      setSearchState(episodeIds, 'searching');
      const { outcome, missing } = await followSearch({
        episodeIds,
        readState: () => fetchSonarrCommandState(commandId),
        readQueued: async () => {
          await pollQueueRef.current();
          return queuedEpisodeIdsRef.current;
        },
        isPaused: () => document.visibilityState === 'hidden',
      });
      setSearchState(missing, outcome === 'done' ? 'not-found' : null);
      if (outcome === 'failed') setActionError('La recherche a échoué sur le serveur');
    },
    [setSearchState]
  );

  const handleSearchEpisode = useCallback(
    async (episodeId: number): Promise<boolean> => {
      if (!sonarrUrl || !sonarrKey) return false;
      try {
        void followEpisodes(await triggerSonarrEpisodeSearch([episodeId]), [episodeId]);
        return true;
      } catch (e: unknown) {
        setActionError(`Recherche impossible : ${readErrorMessage(e)}`);
        return false;
      }
    },
    [sonarrUrl, sonarrKey, followEpisodes]
  );

  /** `episodeIds`: the episodes of the season this search is for. */
  const handleSearchSeason = useCallback(
    async (seriesId: number, seasonNumber: number, episodeIds: readonly number[]): Promise<boolean> => {
      if (!sonarrUrl || !sonarrKey) return false;
      try {
        void followEpisodes(await triggerSonarrSeasonSearch(seriesId, seasonNumber), episodeIds);
        return true;
      } catch (e: unknown) {
        setActionError(`Recherche impossible : ${readErrorMessage(e)}`);
        return false;
      } finally {
        // Monitoring may have changed, even when the search then failed
        void loadSeriesEpisodes(seriesId, true);
      }
    },
    [sonarrUrl, sonarrKey, followEpisodes, loadSeriesEpisodes]
  );

  return {
    series,
    localSeries,
    serverSeries,
    unavailableSeries,
    selectedSeries,
    selectedSeriesEpisodes,
    episodesCache,
    isLoadingEpisodes,
    sonarrQueue,
    episodeSearches,
    addingSeries,
    qualityProfiles,
    selectedQuality,
    isAddingSeries,
    addSeriesError,
    setSelectedQuality,
    selectSeries,
    openAddSeries,
    closeAddSeries,
    handleAddSeries,
    handleDeleteSeries,
    handleDeleteEpisodeFile,
    handleCancelQueueItem,
    handleSearchEpisode,
    handleSearchSeason,
    findInLibrary,
    loadSeries,
    loadSeriesEpisodes,
    prefetchSeriesEpisodes,
    isConfigured: Boolean(sonarrUrl && sonarrKey),
    hasLoaded,
    loadError,
    actionError,
    clearActionError: () => setActionError(null),
  };
}
