import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CloudDownload, Info, Loader2, Play, Trash2, X } from 'lucide-react';
import type { Config, DownloadInfo, Episode, Series, UnifiedQueueItem } from '../../types';
import { usePosterOverrides } from '../../hooks/usePosterOverrides';
import { loadPosterChoices } from '../../services/posterChoices';
import { getImageUrl, getOriginalImageUrl, getStreamUrl, tmdbPathOf } from '../../utils/media';
import { getPosterOverride, setPosterOverride } from '../../utils/posterOverrides';
import { PosterPicker } from '../media/PosterPicker';
import {
  formatEpisodeCount,
  formatEpisodeTag,
  formatSeasonCount,
  getEpisodeAbsence,
  getSeasonNumbers,
  getSeriesStatusText,
  sortEpisodes,
} from '../../utils/series';
import type { EpisodeSearchState } from '../../utils/searchFollow';
import { describeSharedDownload, findOnlySharedDownload, groupSharedDownloads } from '../../utils/sharedDownloads';
import { ConfirmModal } from '../common/ConfirmModal';
import { DL_LIST, DL_SLOT, DL_SLOT_INNER } from '../downloads/downloadClasses';
import { MediaDetailLayout } from '../media/MediaDetailLayout';
import {
  DETAIL_ACTIONS,
  DETAIL_MISSING,
  DETAIL_PLAY,
  DETAIL_PLAY_ICON,
  DETAIL_PLAY_PENDING,
  DETAIL_STATE,
  DETAIL_STATE_DETAIL,
  DETAIL_STATE_ICON,
  DETAIL_STATE_TEXT,
  DETAIL_STATE_TITLE,
  EPISODES_BAR,
  EPISODES_EMPTY,
  EPISODES_FADE,
  EPISODES_PANEL,
  EPISODES_PLACEHOLDER,
  EPISODES_SEASON_ACTIONS,
  EPISODES_SEASON_DOWNLOAD,
  quietButton,
} from '../media/mediaDetailClasses';
import { EpisodeRow, type ServerEpisodeDeleteTarget } from './EpisodeRow';
import { SeasonTabs, seasonTabId } from './SeasonTabs';

/** "S01E03 Titre" (or the tag alone), for the confirmations. */
function episodeLabel(episode: Episode): string {
  const tag = formatEpisodeTag(episode.seasonNumber, episode.episodeNumber);
  return episode.title ? `${tag} ${episode.title}` : tag;
}

interface SeriesDetailViewProps {
  readonly series: Series;
  readonly episodes: Episode[];
  readonly isLoadingEpisodes: boolean;
  readonly downloads: Record<string, DownloadInfo>;
  readonly sonarrQueue: UnifiedQueueItem[];
  readonly episodeSearches: Readonly<Record<number, EpisodeSearchState>>;
  readonly config: Config;
  /** Status banners of the series screen (server unreachable, failed action). */
  readonly notices?: ReactNode;
  /** Back to the list (after a deletion); the top row carries the back button. */
  readonly onBack: () => void;
  readonly onPlay: (pathOrUrl: string, title: string) => void;
  readonly onDownloadEpisode: (series: Series, episode: Episode) => void;
  readonly onCancelDownload: (id: string) => void;
  readonly onDeleteDownload: (id: string, deleteFromDisk: boolean, fallbackFilename?: string) => void;
  readonly onDeleteSeries: (seriesId: number) => void;
  readonly onDeleteEpisodeFile: (seriesId: number, episodeFileId: number) => Promise<void> | void;
  readonly onCancelServerQueue: (queueItem: UnifiedQueueItem) => void;
  /** Both resolve to false when the server did not take the search. */
  readonly onSearchEpisode: (episodeId: number) => Promise<boolean>;
  readonly onSearchSeason: (seriesId: number, seasonNumber: number, episodeIds: readonly number[]) => Promise<boolean>;
}

/** How long the episode list keeps the height it had before a season change (fade + margin) */
const SEASON_HEIGHT_HOLD_MS = 400;

/** The page's scroll area (see App.tsx): the one that must not move when the season changes. */
const PAGE_SCROLLER = '.melia-page';

function playableKey(episode: Episode): string {
  return `episode-${episode.id}`;
}

/**
 * Page of a library series (layout in MediaDetailLayout): the backdrop header holds the
 * facts and the main action (play the first episode available, or what stands in for it),
 * then come the seasons and their episodes, on the same rows as the downloads page.
 */
export function SeriesDetailView({
  series,
  episodes,
  isLoadingEpisodes,
  downloads,
  sonarrQueue,
  episodeSearches,
  config,
  notices,
  onBack,
  onPlay,
  onDownloadEpisode,
  onCancelDownload,
  onDeleteDownload,
  onDeleteSeries,
  onDeleteEpisodeFile,
  onCancelServerQueue,
  onSearchEpisode,
  onSearchSeason,
}: Readonly<SeriesDetailViewProps>) {
  const idPrefix = useId();
  const panelId = `${idPrefix}-episodes`;
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPosterPicker, setShowPosterPicker] = useState(false);
  usePosterOverrides();
  const [deleteLocalEpisodeId, setDeleteLocalEpisodeId] = useState<string | null>(null);
  const [deleteServerTarget, setDeleteServerTarget] = useState<ServerEpisodeDeleteTarget | null>(null);
  // Cancellations wait for a confirmation, as everywhere else in the app
  const [cancelLocalTarget, setCancelLocalTarget] = useState<{
    readonly id: string;
    readonly filename?: string;
    readonly label: string;
  } | null>(null);
  const [cancelServerTarget, setCancelServerTarget] = useState<{
    readonly item: UnifiedQueueItem;
    readonly label: string;
  } | null>(null);
  const [sendingEpisodeIds, setSendingEpisodeIds] = useState<Set<number>>(new Set());
  const [isSendingSeason, setIsSendingSeason] = useState(false);

  const seasons = useMemo(() => getSeasonNumbers(series.seasons), [series.seasons]);
  const activeSeason = selectedSeason !== null && seasons.includes(selectedSeason) ? selectedSeason : seasons[0];

  // Changing season swaps the list: the page keeps its scroll position. The list holds its
  // old height for a moment so a shorter season cannot shrink the page under the reader.
  const panelRef = useRef<HTMLDivElement>(null);
  const keptScrollRef = useRef<number | null>(null);
  const releaseHeightRef = useRef(0);

  const handleSelectSeason = (season: number) => {
    if (season === activeSeason) return;
    const panel = panelRef.current;
    const scroller = panel?.closest<HTMLElement>(PAGE_SCROLLER);
    if (panel && scroller) {
      panel.style.minHeight = `${panel.offsetHeight}px`;
      keptScrollRef.current = scroller.scrollTop;
      window.clearTimeout(releaseHeightRef.current);
      releaseHeightRef.current = window.setTimeout(() => {
        panel.style.minHeight = '';
      }, SEASON_HEIGHT_HOLD_MS);
    }
    setSelectedSeason(season);
  };

  useLayoutEffect(() => {
    const top = keptScrollRef.current;
    keptScrollRef.current = null;
    const scroller = panelRef.current?.closest<HTMLElement>(PAGE_SCROLLER);
    if (top !== null && scroller && scroller.scrollTop !== top) scroller.scrollTop = top;
  }, [activeSeason]);

  useEffect(() => () => window.clearTimeout(releaseHeightRef.current), []);

  const seasonEpisodes = useMemo(
    () => sortEpisodes(episodes.filter(episode => episode.seasonNumber === activeSeason)),
    [episodes, activeSeason]
  );

  const queueByEpisodeId = useMemo(() => {
    const map = new Map<number, UnifiedQueueItem>();
    sonarrQueue.forEach(item => {
      if (item.mediaType === 'episode' && item.mediaId) map.set(item.mediaId, item);
    });
    return map;
  }, [sonarrQueue]);

  const missingSeasonEpisodeIds = useMemo(
    () => seasonEpisodes.filter(ep => !ep.hasFile && !queueByEpisodeId.has(ep.id)).map(ep => ep.id),
    [seasonEpisodes, queueByEpisodeId]
  );
  // Nothing can be found for an episode that has not aired
  const searchableEpisodeIds = useMemo(
    () =>
      seasonEpisodes
        .filter(ep => {
          const absence = getEpisodeAbsence(ep, queueByEpisodeId.has(ep.id));
          return absence !== null && absence !== 'upcoming';
        })
        .map(ep => ep.id),
    [seasonEpisodes, queueByEpisodeId]
  );
  const isSeasonSearching =
    isSendingSeason ||
    (searchableEpisodeIds.length > 0 && searchableEpisodeIds.every(id => episodeSearches[id] === 'searching'));

  const sharedDownloads = useMemo(() => groupSharedDownloads(sonarrQueue), [sonarrQueue]);
  const seasonDownload = findOnlySharedDownload(
    seasonEpisodes.flatMap(ep => queueByEpisodeId.get(ep.id) ?? []),
    sharedDownloads
  );

  const isLoadingEpisodesNow = isLoadingEpisodes && episodes.length === 0;

  const firstPlayableEpisode = useMemo(
    () =>
      sortEpisodes(episodes).find(ep => {
        const dl = downloads[playableKey(ep)];
        return (dl?.status === 'completed' && !!dl.path) || (ep.hasFile && !!ep.episodeFile);
      }),
    [episodes, downloads]
  );

  const handleSearchEpisode = async (episodeId: number) => {
    setSendingEpisodeIds(prev => new Set(prev).add(episodeId));
    try {
      await onSearchEpisode(episodeId);
    } finally {
      setSendingEpisodeIds(prev => {
        const next = new Set(prev);
        next.delete(episodeId);
        return next;
      });
    }
  };

  const handleSearchSeason = async () => {
    if (missingSeasonEpisodeIds.length === 0) return;
    setIsSendingSeason(true);
    try {
      await onSearchSeason(series.id, activeSeason, searchableEpisodeIds);
    } finally {
      setIsSendingSeason(false);
    }
  };

  const askCancelServer = (item: UnifiedQueueItem, label: string) => {
    const shared = item.downloadId ? sharedDownloads.get(item.downloadId) : undefined;
    setCancelServerTarget({ item, label: shared ? describeSharedDownload(shared) : label });
  };

  const handlePlayEpisode = (episode: Episode) => {
    const dl = downloads[playableKey(episode)];
    const tag = formatEpisodeTag(episode.seasonNumber, episode.episodeNumber);
    const title = `${series.title} - ${tag}${episode.title ? ` : ${episode.title}` : ''}`;

    if (dl?.status === 'completed' && dl.path) {
      onPlay(dl.path, title);
    } else if (episode.hasFile && episode.episodeFile) {
      onPlay(getStreamUrl(episode.episodeFile.path, config), title);
    }
  };

  const deleteButton = (
    <button
      type="button"
      className={quietButton('danger')}
      onClick={() => setShowDeleteConfirm(true)}
      title="Supprimer la série du serveur"
      aria-label="Supprimer la série du serveur"
    >
      <Trash2 size={18} aria-hidden="true" />
    </button>
  );

  const renderPrimary = () => {
    if (firstPlayableEpisode) {
      const tag = formatEpisodeTag(firstPlayableEpisode.seasonNumber, firstPlayableEpisode.episodeNumber);
      return (
        <div className={DETAIL_ACTIONS}>
          <button
            type="button"
            className={DETAIL_PLAY}
            onClick={() => handlePlayEpisode(firstPlayableEpisode)}
            title={firstPlayableEpisode.title || undefined}
          >
            <Play className={DETAIL_PLAY_ICON} size={22} fill="currentColor" aria-hidden="true" />
            {`Lancer ${tag}`}
          </button>
          {deleteButton}
        </div>
      );
    }

    // Episodes on their way and the server has files: the play button's room is kept, so
    // nothing moves when they arrive
    if (isLoadingEpisodesNow && (series.statistics?.episodeFileCount ?? 0) > 0) {
      return (
        <div className={DETAIL_ACTIONS}>
          <span className={`${DETAIL_PLAY} ${DETAIL_PLAY_PENDING}`} aria-hidden="true">
            <Play className={DETAIL_PLAY_ICON} size={22} fill="currentColor" aria-hidden="true" />
            Lancer S01E01
          </span>
          {deleteButton}
        </div>
      );
    }

    return (
      <div className={DETAIL_MISSING}>
        <div className={DETAIL_STATE}>
          <Info className={DETAIL_STATE_ICON} size={20} aria-hidden="true" />
          <div className={DETAIL_STATE_TEXT}>
            <p className={DETAIL_STATE_TITLE}>Aucun épisode disponible</p>
            <p className={DETAIL_STATE_DETAIL}>
              Les épisodes téléchargés sur le serveur apparaîtront ici, prêts à être lancés.
            </p>
          </div>
        </div>
        <div className={DETAIL_ACTIONS}>{deleteButton}</div>
      </div>
    );
  };

  const renderEpisodes = () => {
    if (isLoadingEpisodesNow) {
      // Empty rows as many as the season has episodes: the list fills in without moving
      const season = series.seasons?.find(s => s.seasonNumber === activeSeason);
      const count = season?.statistics?.totalEpisodeCount ?? 0;
      return (
        <ul className={DL_LIST} aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <li key={index} className={EPISODES_PLACEHOLDER} />
          ))}
        </ul>
      );
    }
    if (seasonEpisodes.length === 0) {
      return <p className={EPISODES_EMPTY}>Aucun épisode répertorié pour cette saison.</p>;
    }
    return (
      <ul className={`${DL_LIST} ${EPISODES_FADE}`} key={activeSeason}>
        {seasonEpisodes.map(episode => (
          <li key={episode.id} className={DL_SLOT}>
            <div className={DL_SLOT_INNER}>
              <EpisodeRow
                episode={episode}
                series={series}
                download={downloads[playableKey(episode)]}
                queueItem={queueByEpisodeId.get(episode.id)}
                searchState={episodeSearches[episode.id]}
                isSending={sendingEpisodeIds.has(episode.id)}
                onPlay={handlePlayEpisode}
                onDownload={onDownloadEpisode}
                onPause={onCancelDownload}
                onDelete={(id, _deleteFromDisk, filename) =>
                  setCancelLocalTarget({ id, filename, label: episodeLabel(episode) })
                }
                onCancelServerQueue={
                  seasonDownload?.some(item => item.mediaId === episode.id)
                    ? undefined
                    : item => askCancelServer(item, episodeLabel(episode))
                }
                onSearch={handleSearchEpisode}
                onAskDeleteLocal={setDeleteLocalEpisodeId}
                onAskDeleteServer={setDeleteServerTarget}
              />
            </div>
          </li>
        ))}
      </ul>
    );
  };

  const seasonCount = series.statistics?.seasonCount ?? 0;
  const totalEpisodes = series.statistics?.totalEpisodeCount ?? 0;
  const statusText = getSeriesStatusText(series.status);

  return (
    <MediaDetailLayout
      title={series.title}
      fanartUrl={getImageUrl(series, 'fanart')}
      posterUrl={getImageUrl(series, 'poster')}
      onPosterClick={series.tmdbId ? () => setShowPosterPicker(true) : undefined}
      onPosterIntent={
        series.tmdbId && config['TMDB_API_KEY']
          ? () => void loadPosterChoices('tv', series.tmdbId!).catch(() => undefined)
          : undefined
      }
      credit={series.network || undefined}
      facts={
        <>
          {series.year > 0 && <li>{series.year}</li>}
          {statusText && <li>{statusText}</li>}
          {seasonCount > 0 && <li>{formatSeasonCount(seasonCount)}</li>}
          {totalEpisodes > 0 && (
            <li>{formatEpisodeCount(series.statistics?.episodeFileCount ?? 0, totalEpisodes)}</li>
          )}
        </>
      }
      primary={renderPrimary()}
      notices={notices}
      overview={series.overview}
      sections={
        <section className={EPISODES_PANEL} aria-labelledby={`${idPrefix}-episodes-title`}>
          <h3 className="sr-only" id={`${idPrefix}-episodes-title`}>
            Épisodes
          </h3>
          <div className={EPISODES_BAR}>
            <SeasonTabs
              seasons={seasons}
              value={activeSeason}
              onChange={handleSelectSeason}
              idPrefix={idPrefix}
              panelId={panelId}
            />
            <div className={EPISODES_SEASON_ACTIONS}>
              {missingSeasonEpisodeIds.length > 0 && (
                <button
                  type="button"
                  className={`${quietButton('text')} ${EPISODES_SEASON_DOWNLOAD}`}
                  onClick={handleSearchSeason}
                  disabled={isSeasonSearching}
                  aria-busy={isSeasonSearching}
                  title={`Télécharger les ${missingSeasonEpisodeIds.length} épisodes manquants de la saison ${activeSeason}`}
                >
                  {isSeasonSearching ? (
                    <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <CloudDownload size={18} aria-hidden="true" />
                  )}
                  {isSeasonSearching ? 'Recherche…' : 'Télécharger la saison'}
                </button>
              )}
              {seasonDownload && (
                <button
                  type="button"
                  className={`${quietButton('text')} ${EPISODES_SEASON_DOWNLOAD}`}
                  onClick={() => askCancelServer(seasonDownload[0], '')}
                  title={`Annuler le téléchargement sur le serveur (${describeSharedDownload(seasonDownload)})`}
                >
                  <X size={18} aria-hidden="true" />
                  Annuler le téléchargement
                </button>
              )}
            </div>
          </div>
          <div
            ref={panelRef}
            id={panelId}
            role="tabpanel"
            aria-labelledby={seasonTabId(idPrefix, activeSeason)}
          >
            {renderEpisodes()}
          </div>
        </section>
      }
    >
      {series.tmdbId && (
        <PosterPicker
          isOpen={showPosterPicker}
          kind="tv"
          tmdbId={series.tmdbId}
          title={series.title}
          originalUrl={getOriginalImageUrl(series, 'poster')}
          originalPath={tmdbPathOf(getOriginalImageUrl(series, 'poster'))}
          selectedPath={getPosterOverride(series.tmdbId, 'tv')}
          hasKey={Boolean(config['TMDB_API_KEY'])}
          onSelect={path => setPosterOverride(series.tmdbId!, path, 'tv')}
          onClose={() => setShowPosterPicker(false)}
        />
      )}

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title="Supprimer la série"
        message={
          <>
            Voulez-vous vraiment supprimer <strong>{series.title}</strong> du serveur&nbsp;? La série et tous ses
            fichiers vidéo seront définitivement effacés.
          </>
        }
        confirmLabel="Supprimer la série"
        cancelLabel="Annuler"
        variant="danger"
        onConfirm={() => {
          setShowDeleteConfirm(false);
          onDeleteSeries(series.id);
          onBack();
        }}
        onClose={() => setShowDeleteConfirm(false)}
      />

      <ConfirmModal
        isOpen={deleteLocalEpisodeId !== null}
        title="Supprimer l’épisode de cet ordinateur"
        message="Voulez-vous vraiment supprimer cet épisode de votre disque local ? Le fichier vidéo sera définitivement effacé."
        confirmLabel="Supprimer le fichier"
        cancelLabel="Annuler"
        variant="danger"
        onConfirm={() => {
          if (deleteLocalEpisodeId) onDeleteDownload(deleteLocalEpisodeId, true);
          setDeleteLocalEpisodeId(null);
        }}
        onClose={() => setDeleteLocalEpisodeId(null)}
      />

      <ConfirmModal
        isOpen={deleteServerTarget !== null}
        title="Supprimer l’épisode du serveur"
        message={
          deleteServerTarget ? (
            <>
              Voulez-vous vraiment supprimer définitivement le fichier vidéo de{' '}
              <strong>
                {formatEpisodeTag(deleteServerTarget.seasonNumber, deleteServerTarget.episodeNumber)} (
                {deleteServerTarget.title})
              </strong>{' '}
              du serveur&nbsp;?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Supprimer du serveur"
        cancelLabel="Annuler"
        variant="danger"
        onConfirm={() => {
          if (deleteServerTarget) void onDeleteEpisodeFile(series.id, deleteServerTarget.episodeFileId);
          setDeleteServerTarget(null);
        }}
        onClose={() => setDeleteServerTarget(null)}
      />

      <ConfirmModal
        isOpen={cancelLocalTarget !== null}
        title="Annuler le téléchargement"
        message={
          <>
            Voulez-vous vraiment annuler le téléchargement de{' '}
            <strong>
              {series.title} ({cancelLocalTarget?.label})
            </strong>
            &nbsp;?
          </>
        }
        confirmLabel="Annuler le téléchargement"
        cancelLabel="Conserver"
        variant="danger"
        onConfirm={() => {
          if (cancelLocalTarget) onDeleteDownload(cancelLocalTarget.id, true, cancelLocalTarget.filename);
          setCancelLocalTarget(null);
        }}
        onClose={() => setCancelLocalTarget(null)}
      />

      <ConfirmModal
        isOpen={cancelServerTarget !== null}
        title="Annuler le téléchargement sur le serveur"
        message={
          <>
            Voulez-vous vraiment annuler le téléchargement de{' '}
            <strong>
              {series.title} ({cancelServerTarget?.label})
            </strong>{' '}
            sur le serveur&nbsp;?
          </>
        }
        confirmLabel="Annuler le téléchargement"
        cancelLabel="Conserver"
        variant="danger"
        onConfirm={() => {
          if (cancelServerTarget) onCancelServerQueue(cancelServerTarget.item);
          setCancelServerTarget(null);
        }}
        onClose={() => setCancelServerTarget(null)}
      />
    </MediaDetailLayout>
  );
}
