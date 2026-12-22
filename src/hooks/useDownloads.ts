import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { Config, DownloadInfo, Episode, Movie, ProgressPayload, Series } from '../types';
import { coalesceLatest } from '../utils/coalesce';
import { STORAGE_KEYS } from '../utils/constants';
import { formatSize, formatSpeed, formatTime } from '../utils/formatters';
import { getStreamUrl } from '../utils/media';
import {
  startDownload,
  cancelDownload,
  getDownloadPath,
  checkFileExists,
  deleteLocalFile,
  syncMoviesWithDisk,
  syncEpisodesWithDisk,
  syncScannedEpisodesWithDisk,
  getEpisodeDownloadRelativePath,
  getMovieDownloadFilename,
  DownloadError,
} from '../services/downloads';
import { selectFolder, openFolder } from '../services/system';
import { syncDownloadDir } from '../services/runtime';

function readDirHistory(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.DOWNLOAD_DIR_HISTORY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((dir): dir is string => typeof dir === 'string') : [];
  } catch {
    return [];
  }
}

function isBetterKey(candidateKey: string, currentKey: string): boolean {
  const candidateIsNumericEp = /^episode-\d+$/.test(candidateKey);
  const currentIsNumericEp = /^episode-\d+$/.test(currentKey);
  return candidateIsNumericEp && !currentIsNumericEp;
}

function sanitizeSavedItem(key: string, item: DownloadInfo): { normKey: string; cleanItem: DownloadInfo } {
  const normKey = key.startsWith('movie-') || key.startsWith('episode-') ? key : `movie-${key}`;
  const parsedKeyNum = Number(key.replace(/^[a-z]+-/, ''));
  const validKeyNum = !Number.isNaN(parsedKeyNum) && parsedKeyNum > 0 ? parsedKeyNum : undefined;
  const validMediaId =
    typeof item.mediaId === 'number' && !Number.isNaN(item.mediaId) && item.mediaId > 0
      ? item.mediaId
      : undefined;

  const cleanItem: DownloadInfo = {
    ...item,
    id: normKey,
    mediaType: item.mediaType || 'movie',
    mediaId: validMediaId || (typeof item.id === 'number' ? item.id : validKeyNum) || 0,
    status: item.status === 'downloading' ? 'paused' : item.status,
    stats: item.status === 'downloading' ? 'En pause' : item.stats,
  };
  if (cleanItem.status !== 'error' || typeof cleanItem.error !== 'string') delete cleanItem.error;

  return { normKey, cleanItem };
}

function insertDeduplicatedDownload(
  sanitized: Record<string, DownloadInfo>,
  pathToKey: Map<string, string>,
  normKey: string,
  cleanItem: DownloadInfo
): void {
  if (cleanItem.path) {
    const normPath = cleanItem.path.toLowerCase();
    const existingKey = pathToKey.get(normPath);
    if (existingKey) {
      if (isBetterKey(normKey, existingKey)) {
        delete sanitized[existingKey];
        sanitized[normKey] = cleanItem;
        pathToKey.set(normPath, normKey);
      }
      return;
    }
    pathToKey.set(normPath, normKey);
  }

  sanitized[normKey] = cleanItem;
}

export function parseSavedDownloads(saved: string | null): Record<string, DownloadInfo> {
  if (!saved) return {};
  try {
    const parsed: Record<string, DownloadInfo> = JSON.parse(saved);
    const sanitized: Record<string, DownloadInfo> = {};
    const pathToKey = new Map<string, string>();

    for (const [key, item] of Object.entries(parsed)) {
      const { normKey, cleanItem } = sanitizeSavedItem(key, item);
      insertDeduplicatedDownload(sanitized, pathToKey, normKey, cleanItem);
    }
    return sanitized;
  } catch {
    // Corrupted localStorage data; fallback to empty record
    return {};
  }
}

async function resolveCancellationPath(
  id: string,
  dl: DownloadInfo | undefined,
  deleteFromDisk: boolean
): Promise<string | undefined> {
  if (dl?.status !== 'downloading') return dl?.path;
  try {
    const pathFromRust = await cancelDownload(id, deleteFromDisk);
    return pathFromRust || dl.path;
  } catch {
    return dl?.path;
  }
}

async function resolveDeletePath(
  resolvedPath: string | undefined,
  fallbackFilename?: string
): Promise<string | undefined> {
  if (resolvedPath || !fallbackFilename) return resolvedPath;
  try {
    return await getDownloadPath(fallbackFilename);
  } catch {
    return undefined;
  }
}

async function cleanupLocalDownload(
  id: string,
  dl: DownloadInfo | undefined,
  deleteFromDisk: boolean,
  fallbackFilename?: string
): Promise<void> {
  let resolvedPath = await resolveCancellationPath(id, dl, deleteFromDisk);

  if (!deleteFromDisk) return;

  resolvedPath = await resolveDeletePath(resolvedPath, fallbackFilename);
  if (!resolvedPath) return;

  if (dl?.status === 'downloading') {
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  // Throws when the file is still there; a file already gone is not a failure for Rust
  await deleteLocalFile(resolvedPath);
}

/** The entry stays, its file being still there; a download cancelled meanwhile is paused. */
export function applyDeleteFailure(
  prev: Record<string, DownloadInfo>,
  key: string
): Record<string, DownloadInfo> {
  if (prev[key]?.status !== 'downloading') return prev;
  return {
    ...prev,
    [key]: { ...prev[key], status: 'paused', stats: 'En pause', speed: undefined, timeRemaining: undefined },
  };
}

function isInterrupted(info: DownloadInfo | undefined): boolean {
  return info?.status === 'paused' || info?.status === 'error';
}

/** Partial file a new start should continue, wherever the download folder is now. */
export function getResumePath(info: DownloadInfo | undefined): string | null {
  return isInterrupted(info) ? (info?.path ?? null) : null;
}

const fileNameOf = (path: string) => path.split(/[/\\]/).pop();

/** Where a start writes. Rust does not continue a partial file that has another name. */
async function resolveStartPaths(filename: string, partialPath: string | null) {
  const target = await getDownloadPath(filename).catch(() => '');
  const resumePath =
    partialPath && (!target || fileNameOf(partialPath) === fileNameOf(target)) ? partialPath : null;
  return { initialPath: resumePath ?? target, resumePath };
}

/**
 * True when the disk shows another, unfinished file for an interrupted download: the
 * download keeps its own, which may be in a previous folder.
 */
function keepsOwnFile(current: DownloadInfo | undefined, info: DownloadInfo, lostKeys: ReadonlySet<string>): boolean {
  if (!current?.path || !info.path || !isInterrupted(current)) return false;
  if (current.path.toLowerCase() === info.path.toLowerCase()) return false;
  return info.status !== 'completed' && !lostKeys.has(current.id);
}

/** Interrupted downloads whose partial file is gone while the disk offers another one. */
async function findLostFiles(
  downloads: Record<string, DownloadInfo>,
  updated: Record<string, DownloadInfo>
): Promise<Set<string>> {
  const lost = new Set<string>();
  await Promise.all(
    Object.entries(updated).map(async ([key, info]) => {
      const current = downloads[key];
      if (!current || !keepsOwnFile(current, info, lost)) return;
      try {
        if (!(await checkFileExists(current.path!))) lost.add(key);
      } catch {
        // Unknown: keep the file the download points to
      }
    })
  );
  return lost;
}

export async function getValidExistingKeys(downloads: Record<string, DownloadInfo>): Promise<Set<string>> {
  const validKeys = new Set<string>();
  const toCheck: [string, string][] = [];
  for (const [key, info] of Object.entries(downloads)) {
    // Only a finished download disappears with its file: the others may not have created it yet
    if (info.status !== 'completed' || !info.path) {
      validKeys.add(key);
    } else {
      toCheck.push([key, info.path]);
    }
  }

  const checks = await Promise.all(
    toCheck.map(async ([key, path]) => {
      try {
        return (await checkFileExists(path)) ? key : null;
      } catch {
        // If check fails, retain key to prevent accidental cleanup
        return key;
      }
    })
  );
  for (const key of checks) {
    if (key) validKeys.add(key);
  }
  return validKeys;
}

function hasDownloadsChanged(prev: Record<string, DownloadInfo>, next: Record<string, DownloadInfo>): boolean {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);
  if (prevKeys.length !== nextKeys.length) return true;

  for (const key of nextKeys) {
    const p = prev[key];
    const n = next[key];
    if (
      p?.status !== n.status ||
      p?.path !== n.path ||
      p?.progress !== n.progress ||
      p?.stats !== n.stats ||
      p?.sizeStr !== n.sizeStr ||
      p?.error !== n.error
    ) {
      return true;
    }
  }
  return false;
}

function mergeExistingDownloads(
  prev: Record<string, DownloadInfo>,
  validExistingKeys: Set<string>,
  pathToKey: Map<string, string>
): Record<string, DownloadInfo> {
  const next: Record<string, DownloadInfo> = {};

  for (const [key, info] of Object.entries(prev)) {
    if (info.status === 'downloading' || validExistingKeys.has(key)) {
      if (info.path) {
        const normPath = info.path.toLowerCase();
        const existingKey = pathToKey.get(normPath);
        if (existingKey) {
          const isKeptRunning = next[existingKey]?.status === 'downloading';
          if (!isKeptRunning && (info.status === 'downloading' || isBetterKey(key, existingKey))) {
            delete next[existingKey];
            next[key] = info;
            pathToKey.set(normPath, key);
          }
          continue;
        }
        pathToKey.set(normPath, key);
      }
      next[key] = info;
    }
  }

  return next;
}

/** An entry completed by what was found on disk. */
function overlayDiskInfo(
  current: DownloadInfo | undefined,
  info: DownloadInfo,
  id: string,
  lostKeys: ReadonlySet<string>
): DownloadInfo {
  if (current && keepsOwnFile(current, info, lostKeys)) return current;
  const merged: DownloadInfo = { ...current, ...info, id };
  // A partial file says nothing new about an interrupted download: keep it, with its reason
  if (current?.status === 'error' && info.status === 'paused') merged.status = 'error';
  if (merged.status !== 'error') delete merged.error;
  return merged;
}

function mergeUpdatedItem(
  next: Record<string, DownloadInfo>,
  key: string,
  newInfo: DownloadInfo,
  pathToKey: Map<string, string>,
  lostKeys: ReadonlySet<string>
): void {
  if (next[key]?.status === 'downloading') {
    return;
  }

  if (newInfo.path) {
    const normPath = newInfo.path.toLowerCase();
    const existingKey = pathToKey.get(normPath);
    if (existingKey) {
      const current = next[existingKey];
      if (current?.status === 'downloading') return;
      if (isBetterKey(key, existingKey)) {
        delete next[existingKey];
        next[key] = overlayDiskInfo(current, newInfo, key, lostKeys);
        pathToKey.set(normPath, key);
      } else {
        next[existingKey] = overlayDiskInfo(current, newInfo, existingKey, lostKeys);
      }
      return;
    }
    pathToKey.set(normPath, key);
  }

  next[key] = overlayDiskInfo(next[key], newInfo, key, lostKeys);
}

function mergeUpdatedDownloads(
  next: Record<string, DownloadInfo>,
  updated: Record<string, DownloadInfo>,
  pathToKey: Map<string, string>,
  lostKeys: ReadonlySet<string>
): void {
  for (const [key, newInfo] of Object.entries(updated)) {
    mergeUpdatedItem(next, key, newInfo, pathToKey, lostKeys);
  }
}

export function computeNextSyncedDownloads(
  prev: Record<string, DownloadInfo>,
  updated: Record<string, DownloadInfo>,
  validExistingKeys: Set<string>,
  lostKeys: ReadonlySet<string> = new Set()
): Record<string, DownloadInfo> {
  const pathToKey = new Map<string, string>();
  const next = mergeExistingDownloads(prev, validExistingKeys, pathToKey);
  mergeUpdatedDownloads(next, updated, pathToKey, lostKeys);
  return hasDownloadsChanged(prev, next) ? next : prev;
}

/**
 * Applies a progress event. It never finishes a download (only the end of the command does), and
 * an event arriving late cannot restart one that was paused or finished.
 */
export function applyDownloadProgress(
  prev: Record<string, DownloadInfo>,
  payload: ProgressPayload
): Record<string, DownloadInfo> {
  const current = prev[payload.id];
  if (!payload.total || current?.status !== 'downloading') return prev;

  const percent = payload.downloaded >= payload.total ? 100 : Math.floor((payload.downloaded / payload.total) * 100);
  const sizeStr = `${formatSize(payload.downloaded)} / ${formatSize(payload.total)}`;
  const speed = payload.speed ? formatSpeed(payload.speed) : current.speed;
  let timeRemaining = current.timeRemaining;
  if (percent >= 100) timeRemaining = undefined;
  else if (payload.speed && payload.speed > 0) {
    timeRemaining = formatTime((payload.total - payload.downloaded) / payload.speed);
  }

  return {
    ...prev,
    [payload.id]: {
      ...current,
      progress: percent,
      sizeStr,
      speed,
      timeRemaining,
      stats: [sizeStr, speed, timeRemaining].filter(Boolean).join('   •   '),
    },
  };
}

export function applyDownloadComplete(
  prev: Record<string, DownloadInfo>,
  key: string,
  savedPath: string
): Record<string, DownloadInfo> {
  const completed: DownloadInfo = {
    ...prev[key],
    status: 'completed',
    path: savedPath,
    progress: 100,
    // The total size alone, once the last progress figures no longer apply
    stats: prev[key]?.sizeStr?.split(' / ')[1] ?? '',
    speed: undefined,
    timeRemaining: undefined,
  };
  delete completed.error;
  return { ...prev, [key]: completed };
}

/** A download stopped by a pause, or interrupted: `reason` says why in that second case. */
export function applyDownloadStop(
  prev: Record<string, DownloadInfo>,
  key: string,
  isPaused: boolean,
  reason?: string
): Record<string, DownloadInfo> {
  const stopped: DownloadInfo = {
    ...prev[key],
    status: isPaused ? 'paused' : 'error',
    stats: isPaused ? 'En pause' : 'Erreur',
    speed: undefined,
    error: isPaused ? undefined : reason,
  };
  return { ...prev, [key]: stopped };
}

export function useDownloads() {
  const [downloads, setDownloads] = useState<Record<string, DownloadInfo>>(() => {
    return parseSavedDownloads(localStorage.getItem(STORAGE_KEYS.DOWNLOADS));
  });

  const [downloadDir, setDownloadDir] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEYS.DOWNLOAD_DIR) || '';
  });

  // Folders used before the current one (files downloaded there must stay usable)
  const [previousDirs, setPreviousDirs] = useState<string[]>(readDirHistory);

  const rememberDir = (dir: string) => {
    if (!dir) return;
    setPreviousDirs(prev => {
      const next = [dir, ...prev.filter(item => item !== dir)].slice(0, 10);
      try {
        localStorage.setItem(STORAGE_KEYS.DOWNLOAD_DIR_HISTORY, JSON.stringify(next));
      } catch {
        // Storage write failed; the history stays in memory
      }
      return next;
    });
  };

  // The download folders are held by Rust: every path command is restricted to them
  useEffect(() => {
    void syncDownloadDir(downloadDir, previousDirs);
  }, [downloadDir, previousDirs]);

  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Downloads being deleted: what their transfer reports no longer changes their entry
  const cancelledIdsRef = useRef<Set<string>>(new Set());
  const downloadsRef = useRef<Record<string, DownloadInfo>>(downloads);
  downloadsRef.current = downloads;

  // Save to localStorage on downloads state change
  useEffect(() => {
    downloadsRef.current = downloads;
    try {
      localStorage.setItem(STORAGE_KEYS.DOWNLOADS, JSON.stringify(downloads));
    } catch {
      // Ignore storage write errors (e.g. storage full)
    }
  }, [downloads]);

  // Listen to Tauri download_progress event
  useEffect(() => {
    const unlistenPromise = listen<ProgressPayload>('download_progress', event => {
      const payload = event.payload;
      setDownloads(prev => (cancelledIdsRef.current.has(payload.id) ? prev : applyDownloadProgress(prev, payload)));
    });

    return () => {
      unlistenPromise.then(f => f());
    };
  }, []);

  const handleDownloadComplete = (key: string, savedPath: string) => {
    // handleDeleteDownload decides what becomes of the entry
    if (cancelledIdsRef.current.delete(key)) return;
    setDownloads(prev => applyDownloadComplete(prev, key, savedPath));
  };

  /** Returns true when the download really failed (not paused, cancelled or already running). */
  const handleDownloadFailure = (key: string, error: unknown): boolean => {
    const code = error instanceof DownloadError ? error.code : 'FAILED';
    // Duplicate start refused by Rust: the original download is still running, leave it alone.
    if (code === 'ALREADY_RUNNING') return false;
    // A cancel only comes from a deletion, which may still fail: it removes the entry itself
    if (cancelledIdsRef.current.delete(key) || code === 'CANCELLED') return false;
    const isPaused = code === 'PAUSED';
    const reason = error instanceof DownloadError ? error.message : undefined;
    setDownloads(prev => applyDownloadStop(prev, key, isPaused, reason));
    return !isPaused;
  };

  /** Resolves to false when the download failed, so callers (auto-download) can retry later. */
  const handleDownloadMovie = async (movie: Movie, config: Config): Promise<boolean> => {
    const key = `movie-${movie.id}`;
    if (!movie.movieFile) return false;
    if (downloadsRef.current[key]?.status === 'downloading') return true;
    cancelledIdsRef.current.delete(key);

    const url = getStreamUrl(movie.movieFile.path, config);
    const filename = getMovieDownloadFilename(movie);
    const { initialPath, resumePath } = await resolveStartPaths(filename, getResumePath(downloadsRef.current[key]));

    setDownloads(prev => ({
      ...prev,
      [key]: {
        id: key,
        mediaType: 'movie',
        mediaId: movie.id,
        title: movie.title,
        progress: prev[key]?.progress || 0,
        stats: 'Démarrage...',
        status: 'downloading',
        speed: undefined,
        path: initialPath || prev[key]?.path,
      },
    }));

    try {
      const savedPath = await startDownload(url, filename, key, resumePath);
      handleDownloadComplete(key, savedPath);
      return true;
    } catch (e) {
      return !handleDownloadFailure(key, e);
    }
  };

  /** `previousPath`: partial file of an entry the caller removed under another key. */
  const handleDownloadEpisode = async (
    series: Series,
    episode: Episode,
    config: Config,
    previousPath: string | null = null
  ): Promise<boolean> => {
    const key = `episode-${episode.id}`;
    if (!episode.episodeFile) return false;
    if (downloadsRef.current[key]?.status === 'downloading') return true;
    cancelledIdsRef.current.delete(key);

    const url = getStreamUrl(episode.episodeFile.path, config);
    const relPath = getEpisodeDownloadRelativePath(series, episode);
    const sStr = String(episode.seasonNumber).padStart(2, '0');
    const eStr = String(episode.episodeNumber).padStart(2, '0');
    const titlePart = episode.title ? ` • ${episode.title}` : '';
    const subTitle = `S${sStr}E${eStr}${titlePart}`;
    const { initialPath, resumePath } = await resolveStartPaths(
      relPath,
      previousPath || getResumePath(downloadsRef.current[key])
    );

    setDownloads(prev => ({
      ...prev,
      [key]: {
        id: key,
        mediaType: 'episode',
        mediaId: episode.id,
        seriesId: series.id,
        seasonNumber: episode.seasonNumber,
        episodeNumber: episode.episodeNumber,
        title: series.title,
        subTitle,
        progress: prev[key]?.progress || 0,
        stats: 'Démarrage...',
        status: 'downloading',
        speed: undefined,
        path: initialPath || prev[key]?.path,
      },
    }));

    try {
      const savedPath = await startDownload(url, relPath, key, resumePath);
      handleDownloadComplete(key, savedPath);
      return true;
    } catch (e) {
      return !handleDownloadFailure(key, e);
    }
  };

  const handleCancelDownload = async (id: string) => {
    try {
      await cancelDownload(id, false);
      setDownloads(prev => {
        if (!prev[id]) return prev;
        return {
          ...prev,
          [id]: {
            ...prev[id],
            status: 'paused',
            speed: undefined,
          },
        };
      });
    } catch {
      // Cancellation error ignored
    }
  };

  const handleDeleteDownload = async (
    id: string,
    deleteFromDisk: boolean = true,
    fallbackFilename?: string
  ) => {
    cancelledIdsRef.current.add(id);
    setDeleteError(null);
    const dl = downloadsRef.current[id];
    try {
      await cleanupLocalDownload(id, dl, deleteFromDisk, fallbackFilename);
    } catch (e: unknown) {
      setDeleteError(typeof e === 'string' ? e : (e as Error)?.message || 'Erreur inconnue');
      // Rust refuses to look outside the known folders: such an entry could never be removed
      const isReachable = !dl?.path || (await checkFileExists(dl.path).then(() => true, () => false));
      if (isReachable) {
        cancelledIdsRef.current.delete(id);
        setDownloads(prev => applyDeleteFailure(prev, id));
        return;
      }
    }
    // A running transfer has yet to report its end, which clears the mark
    if (dl?.status !== 'downloading') cancelledIdsRef.current.delete(id);

    setDownloads(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleSelectFolder = async () => {
    try {
      const selected = await selectFolder();
      if (selected) {
        if (selected !== downloadDir) rememberDir(downloadDir);
        setDownloadDir(selected);
        localStorage.setItem(STORAGE_KEYS.DOWNLOAD_DIR, selected);
      }
    } catch {
      // Selection dialog cancelled; ignore
    }
  };

  const handleOpenFolder = async (defaultDir?: string) => {
    try {
      const path = downloadDir || defaultDir || '';
      if (path) {
        await openFolder(path);
      }
    } catch {
      // Folder open failed; ignore
    }
  };

  const handleResetFolder = (defaultDir: string) => {
    if (defaultDir) {
      if (defaultDir !== downloadDir) rememberDir(downloadDir);
      setDownloadDir(defaultDir);
      localStorage.removeItem(STORAGE_KEYS.DOWNLOAD_DIR);
    }
  };

  const readDisk = useCallback(async (
    moviesList: Movie[],
    seriesList: { series: Series; episodes: Episode[] }[],
    targetDir: string,
    allSeries: Series[] = []
  ) => {
    if (!targetDir) return;
    const movieUpdates = moviesList.length ? await syncMoviesWithDisk(moviesList, targetDir) : {};
    let episodeUpdates: Record<string, DownloadInfo> = {};

    // 1. Scan the disk directly to discover all downloaded episodes (handles launch when episodesCache is empty)
    if (targetDir) {
      const scannedDisk = await syncScannedEpisodesWithDisk(allSeries, targetDir, downloadsRef.current);
      episodeUpdates = { ...episodeUpdates, ...scannedDisk };
    }

    // 2. Overlay with exact Sonarr episode metadata if available
    for (const item of seriesList) {
      if (item.episodes.length) {
        const epDisk = await syncEpisodesWithDisk(item.episodes, item.series, targetDir);
        episodeUpdates = { ...episodeUpdates, ...epDisk };
      }
    }

    const updated = { ...movieUpdates, ...episodeUpdates };
    const validExistingKeys = await getValidExistingKeys(downloadsRef.current);

    const lostKeys = await findLostFiles(downloadsRef.current, updated);

    setDownloads(prev => computeNextSyncedDownloads(prev, updated, validExistingKeys, lostKeys));
  }, []);

  // Movies and series arrive one after the other: one pass over the disk for both
  const syncWithDisk = useMemo(() => coalesceLatest(readDisk, 300), [readDisk]);

  const activeCount = useMemo(() => {
    return Object.values(downloads).filter(d => d.status === 'downloading').length;
  }, [downloads]);

  return {
    downloads,
    downloadDir,
    activeCount,
    handleDownload: handleDownloadMovie,
    handleDownloadMovie,
    handleDownloadEpisode,
    handleCancelDownload,
    handleDeleteDownload,
    handleSelectFolder,
    handleOpenFolder,
    handleResetFolder,
    syncWithDisk,
    deleteError,
    clearDeleteError: () => setDeleteError(null),
  };
}
