import { useMemo, type ReactNode } from 'react';
import { CalendarClock, Clock, Download, HardDrive, SearchX, Server, Settings } from 'lucide-react';
import { TabType } from '../../types';
import { MovieGroup, MovieGroupKey } from '../../utils/movieGroups';
import { SeriesGroupKey, SeriesLibraryGroup } from '../../utils/seriesGroups';
import { LibraryGroupTree } from './LibraryGroupTree';
import { useSidebarWidth } from '../../hooks/useSidebarWidth';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../../utils/sidebarWidth';
import {
  SIDEBAR_COUNT,
  SIDEBAR_LINK_LABEL,
  SIDEBAR_LIST,
  SIDEBAR_NAV,
  SIDEBAR_RESIZER,
  SIDEBAR_TOP,
  sidebarClass,
  sidebarLinkClass,
  sidebarLinkIconClass,
} from './layoutClasses';

/** macOS sidebar icon size (medium rows), matches --sidebar-icon-size. */
const ICON_SIZE = 16;

const MOVIE_GROUP_ICONS: Record<MovieGroupKey, ReactNode> = {
  local: <HardDrive size={ICON_SIZE} />,
  downloading: <Download size={ICON_SIZE} />,
  server: <Server size={ICON_SIZE} />,
  upcoming: <CalendarClock size={ICON_SIZE} />,
  missing: <SearchX size={ICON_SIZE} />,
};

const SERIES_GROUP_ICONS: Record<SeriesGroupKey, ReactNode> = {
  local: <HardDrive size={ICON_SIZE} />,
  server: <Server size={ICON_SIZE} />,
  waiting: <Clock size={ICON_SIZE} />,
};

interface SidebarProps {
  readonly id: string;
  /** Hidden: out of the layout and out of reach until the toggle shows it again. */
  readonly isCollapsed: boolean;
  readonly activeTab: TabType;
  readonly onSelectTab: (tab: TabType) => void;
  readonly activeDownloadCount: number;
  /** Library groups listed under "Films", on every screen. */
  readonly movieGroups: readonly MovieGroup[];
  /** Group being read on the movies screen; null elsewhere. */
  readonly activeMovieGroup: MovieGroupKey | null;
  readonly onSelectMovieGroup: (key: MovieGroupKey) => void;
  /** Library groups listed under "Séries", on every screen. */
  readonly seriesGroups: readonly SeriesLibraryGroup[];
  /** Group being read on the series screen; null elsewhere. */
  readonly activeSeriesGroup: SeriesGroupKey | null;
  readonly onSelectSeriesGroup: (key: SeriesGroupKey) => void;
}

interface NavItemProps {
  readonly label: string;
  readonly icon?: ReactNode;
  readonly isActive: boolean;
  /** Carries the selection fill: the page on screen, unless one of its groups has it. */
  readonly isFilled: boolean;
  readonly onClick: () => void;
  readonly ariaLabel?: string;
  readonly trailing?: ReactNode;
}

function NavItem({ label, icon, isActive, isFilled, onClick, ariaLabel, trailing }: Readonly<NavItemProps>) {
  return (
    <button
      type="button"
      className={sidebarLinkClass(isActive, isFilled)}
      aria-current={isActive ? 'page' : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      {icon && <span className={sidebarLinkIconClass(isActive)} aria-hidden="true">{icon}</span>}
      <span className={SIDEBAR_LINK_LABEL}>{label}</span>
      {trailing}
    </button>
  );
}

export function Sidebar({
  id,
  isCollapsed,
  activeTab,
  onSelectTab,
  activeDownloadCount,
  movieGroups,
  activeMovieGroup,
  onSelectMovieGroup,
  seriesGroups,
  activeSeriesGroup,
  onSelectSeriesGroup,
}: Readonly<SidebarProps>) {
  const hasActiveDownloads = activeDownloadCount > 0;
  const resize = useSidebarWidth();
  const movieItems = useMemo(
    () => movieGroups.map(group => ({ key: group.key, title: group.title, count: group.movies.length })),
    [movieGroups]
  );
  const seriesItems = useMemo(
    () => seriesGroups.map(group => ({ key: group.key, title: group.title, count: group.series.length })),
    [seriesGroups]
  );
  const hasCurrentMovieGroup = movieItems.some(item => item.key === activeMovieGroup);
  const hasCurrentSeriesGroup = seriesItems.some(item => item.key === activeSeriesGroup);

  return (
    <aside id={id} className={sidebarClass(isCollapsed)}>
      {/* Window drag area under the top row (traffic lights, logo, toggle) */}
      <div className={SIDEBAR_TOP} data-tauri-drag-region="true" />

      {/* Trailing edge: drag it (or use the arrow keys) to resize; double click resets */}
      <div
        className={SIDEBAR_RESIZER}
        role="separator"
        aria-orientation="vertical"
        aria-label="Largeur de la barre latérale"
        aria-valuemin={SIDEBAR_MIN_WIDTH}
        aria-valuemax={SIDEBAR_MAX_WIDTH}
        aria-valuenow={resize.width}
        tabIndex={isCollapsed ? -1 : 0}
        {...resize.handleProps}
      />

      <nav className={SIDEBAR_NAV} aria-label="Navigation principale">
        <ul className={SIDEBAR_LIST}>
          <li>
            <NavItem
              label="Films"
              isActive={activeTab === 'movies'}
              isFilled={activeTab === 'movies' && !hasCurrentMovieGroup}
              onClick={() => onSelectTab('movies')}
            />
            {movieItems.length > 0 && (
              <LibraryGroupTree
                groups={movieItems}
                icons={MOVIE_GROUP_ICONS}
                activeKey={activeMovieGroup}
                onSelect={onSelectMovieGroup}
                label="Groupes de films"
                noun={{ one: 'film', many: 'films' }}
              />
            )}
          </li>
          <li>
            <NavItem
              label="Séries"
              isActive={activeTab === 'series'}
              isFilled={activeTab === 'series' && !hasCurrentSeriesGroup}
              onClick={() => onSelectTab('series')}
            />
            {seriesItems.length > 0 && (
              <LibraryGroupTree
                groups={seriesItems}
                icons={SERIES_GROUP_ICONS}
                activeKey={activeSeriesGroup}
                onSelect={onSelectSeriesGroup}
                label="Groupes de séries"
                noun={{ one: 'série', many: 'séries' }}
              />
            )}
          </li>
          <li>
            <NavItem
              label="Téléchargements"
              icon={<Download size={ICON_SIZE} />}
              isActive={activeTab === 'downloads'}
              isFilled={activeTab === 'downloads'}
              onClick={() => onSelectTab('downloads')}
              ariaLabel={
                hasActiveDownloads ? `Téléchargements, ${activeDownloadCount} en cours` : undefined
              }
              trailing={
                hasActiveDownloads && (
                  <span className={SIDEBAR_COUNT} aria-hidden="true">
                    {activeDownloadCount}
                  </span>
                )
              }
            />
          </li>
        </ul>

        <ul className={SIDEBAR_LIST}>
          <li>
            <NavItem
              label="Paramètres"
              icon={<Settings size={ICON_SIZE} />}
              isActive={activeTab === 'settings'}
              isFilled={activeTab === 'settings'}
              onClick={() => onSelectTab('settings')}
            />
          </li>
        </ul>
      </nav>
    </aside>
  );
}
