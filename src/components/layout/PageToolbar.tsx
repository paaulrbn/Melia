import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, Search, X } from 'lucide-react';
import { IconButton } from '../ui';
import { IS_MAC } from '../../hooks/useSidebar';
import { motionTiming } from '../../utils/motion';
import { SearchOpenContext } from './searchState';
import {
  BACK_BUTTON,
  BACK_ICON,
  BACK_LABEL,
  BACK_SLOT,
  SEARCH_CLEAR,
  SEARCH_FIELD,
  SEARCH_HINT,
  SEARCH_INPUT,
  SEARCH_SLOT,
  SEARCH_TRIGGER,
  TOPBAR,
  TOPBAR_LEAD,
} from './layoutClasses';

const SHORTCUT_HINT = IS_MAC ? '⌘K' : 'Ctrl K';
/** Gap kept between the open field and the window bar. */
const OPEN_SEARCH_GAP = 12;
/** The folded tabs and the gaps around them: the capsule's margins and the slot's. */
const FOLDED_TABS_SPACE = 36 + 24 + 4;
/** Closed capsule: the magnifier alone, as wide as high. */
const CLOSED_SEARCH_WIDTH = 36;
const SHORTCUT_ARIA = IS_MAC ? 'Meta+K' : 'Control+K';

export interface PageToolbarSearch {
  readonly query: string;
  /** Accessible name of the field, e.g. "Rechercher un film". */
  readonly label: string;
  readonly placeholder: string;
  readonly onChange: (term: string) => void;
  readonly onClear: () => void;
}

export interface PageToolbarBack {
  /** True while a sub-page is open (movie detail): the button fades in. */
  readonly isShown: boolean;
  /** Accessible name, e.g. "Retour aux films". */
  readonly label: string;
  /** Visible word after the chevron: the page it goes back to, e.g. "Films". */
  readonly text: string;
  readonly onBack: () => void;
}

interface PageToolbarProps {
  /** Window bar (traffic lights, logo, sidebar toggle), kept mounted across pages. */
  readonly leading: ReactNode;
  /** Back button of a sub-page (movie detail), on the content's leading edge. */
  readonly back?: PageToolbarBack;
  /** Page tabs, shown in the middle of the row while the sidebar is hidden. */
  readonly tabs?: ReactNode;
  /** True while the tabs are on screen (they stay mounted to fade in and out). */
  readonly areTabsShown?: boolean;
  /** Pages without a search (downloads, settings) leave the row empty there. */
  readonly search?: PageToolbarSearch;
}

/**
 * Top row of the window: window bar (and on a sub-page the back button) on the leading
 * side, the search trigger on the trailing edge of the content below: one element that slides and resizes with the sidebar: the text field while it is docked, a magnifier capsule after the centred tabs while it is hidden. The page has no visible title here:
 * the sidebar, or the tabs that replace it, already say where you are. While the sidebar
 * is hidden, the tabs sit in the middle.
 * The empty space stays a window drag area.
 */
export function PageToolbar({ leading, back, tabs, areTabsShown = false, search }: Readonly<PageToolbarProps>) {
  const isBackShown = back?.isShown ?? false;
  // Nothing over the content column (no back button, search or tabs): the material and
  // its fade would only blur the page under an empty row, so it fades out
  const isEmpty = !isBackShown && !search && !areTabsShown;
  // Nothing but the back button could fill the row: the page under a detail page has an empty
  // bar, so a swipe fades the material in and out with the detail page
  const isBare = !search && !areTabsShown;

  const headerRef = useRef<HTMLElement>(null);
  const [isOpened, setIsOpened] = useState(false);
  // Hidden sidebar: the capsule stays open as long as it holds a search
  const isSearchOpen = areTabsShown && !!search && (isOpened || search.query !== '');
  // The fold keeps its value while the sidebar is docked: the tabs fade out folded, menu icon
  // included, instead of unfolding as they leave
  const lastWanted = useRef(isSearchOpen);
  if (areTabsShown) lastWanted.current = isSearchOpen;
  const foldStyle = useSearchFold(headerRef, areTabsShown ? isSearchOpen : lastWanted.current, areTabsShown);

  // A new page starts with a closed search, and so does the docked sidebar: the capsule was
  // opened by hand, it must not come back open the next time the sidebar is hidden
  const label = search?.label;
  useEffect(() => setIsOpened(false), [label, areTabsShown]);

  const onClear = search?.onClear;
  const closeSearch = useCallback(() => {
    onClear?.();
    setIsOpened(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [onClear]);
  const searchOpen = useMemo(
    () => ({ isOpen: isSearchOpen, setIsOpened, closeSearch }),
    [isSearchOpen, closeSearch]
  );

  return (
    <SearchOpenContext value={searchOpen}>
      <header
        ref={headerRef}
        className={TOPBAR}
        style={foldStyle}
        data-tauri-drag-region="true"
        data-empty={isEmpty ? 'true' : 'false'}
        data-bare={isBare ? 'true' : 'false'}
      >
        {/* Translucent material over the content column */}
        <div className="app-topbar-backdrop" aria-hidden="true" />
        <div className={TOPBAR_LEAD} data-tauri-drag-region="true">
          {leading}
          {/* No drag attribute on the button: in Tauri only the clicked element counts, so it
              never moves the window. Kept mounted so it can fade out. */}
          {back && (
            <div
              className={BACK_SLOT}
              data-state={isBackShown ? 'back' : 'none'}
              data-sidebar-follow=""
            >
              <button
                type="button"
                className={BACK_BUTTON}
                aria-label={back.label}
                aria-keyshortcuts="Escape"
                inert={!isBackShown}
                onClick={back.onBack}
              >
                <ChevronLeft className={BACK_ICON} size={18} aria-hidden="true" />
                <span className={BACK_LABEL}>{back.text}</span>
              </button>
            </div>
          )}
        </div>

        {tabs}

        {/* Remounted per page so the field never carries one page's state to the other */}
        {search && <PageSearch key={search.label} search={search} isCollapsed={areTabsShown} />}
      </header>
    </SearchOpenContext>
  );
}

/**
 * The capsule search and the tabs folding into their menu button are one motion: --fold on the
 * top row, 0 closed to 1 open, animated here once, the same way in both directions. Widths and
 * fades are functions of it (layoutClasses), so nothing starts late or runs on its own clock,
 * and closing is the opening played back. Also measures what the motion needs, the width of the
 * unfolded tabs and of the open field, and returns it with --fold as the row's style.
 */
function useSearchFold(headerRef: RefObject<HTMLElement | null>, isFolded: boolean, areTabsShown: boolean): CSSProperties {
  const wasFolded = useRef(isFolded);
  const wereTabsShown = useRef(areTabsShown);
  const animation = useRef<Animation | null>(null);
  const [metrics, setMetrics] = useState<{ tabsFull?: number; openWidth?: number }>({});

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => {
      const lead = header.querySelector('.topbar-lead');
      const list = header.querySelector<HTMLElement>('.top-tabs-list');
      const tabsFull = list ? list.scrollWidth + 8 : undefined;
      if (!lead) {
        setMetrics(previous => (previous.tabsFull === tabsFull ? previous : { ...previous, tabsFull }));
        return;
      }
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const maxWidth = parseFloat(getComputedStyle(header).getPropertyValue('--search-max-width')) * rem;
      const bounds = header.getBoundingClientRect();
      // The tabs, folded, and the field are centred together: the same room on both sides
      // The lead stretches over its column, which depends on the field's width: its content ends
      // where its last child does
      const leadEnd = Array.from(lead.children).reduce((end, child) => Math.max(end, child.getBoundingClientRect().right), 0);
      const room = bounds.width - 2 * (leadEnd - bounds.left + OPEN_SEARCH_GAP) - FOLDED_TABS_SPACE;
      const openWidth = Math.max(CLOSED_SEARCH_WIDTH, Math.min(maxWidth, room));
      setMetrics(previous =>
        previous.tabsFull === tabsFull && previous.openWidth === openWidth ? previous : { tabsFull, openWidth }
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    // Applied before this frame is painted: a later render would show the old width once
    const observer = new ResizeObserver(() => flushSync(measure));
    observer.observe(header);
    header.querySelectorAll('.topbar-lead, .top-tabs-list').forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [headerRef, areTabsShown]);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const was = wasFolded.current;
    wasFolded.current = isFolded;
    const hasSidebarToggled = wereTabsShown.current !== areTabsShown;
    wereTabsShown.current = areTabsShown;
    if (!header) return;
    // The sidebar toggling moves the search itself (useSidebar): the fold only snaps to its
    // value there, two motions would pull the field two ways
    if (hasSidebarToggled) {
      animation.current?.cancel();
      animation.current = null;
      return;
    }
    if (was === isFolded) return;
    // Started again mid-motion: from where it is
    const isRunning = animation.current?.playState === 'running';
    const from = isRunning ? parseFloat(getComputedStyle(header).getPropertyValue('--fold')) : was ? 1 : 0;
    animation.current?.cancel();
    animation.current = null;
    const timing = motionTiming('search-morph');
    if (!timing) return;
    animation.current = header.animate({ '--fold': [`${from}`, isFolded ? '1' : '0'] }, timing);
  }, [headerRef, isFolded, areTabsShown]);

  return {
    '--fold': isFolded ? 1 : 0,
    '--tabs-full': metrics.tabsFull === undefined ? undefined : `${metrics.tabsFull}px`,
    '--search-open-w': metrics.openWidth === undefined ? undefined : `${metrics.openWidth}px`,
  } as CSSProperties;
}

function PageSearch({ search, isCollapsed }: Readonly<{ search: PageToolbarSearch; isCollapsed: boolean }>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { isOpen: isCapsuleOpen, setIsOpened } = useContext(SearchOpenContext);
  // A plain text field while the sidebar is docked; hidden, a capsule opened by a click or the
  // shortcut
  const isOpen = !isCollapsed || isCapsuleOpen;

  useEffect(() => {
    if (isCapsuleOpen) inputRef.current?.focus();
  }, [isCapsuleOpen]);

  // Cmd+K (macOS) / Ctrl+K elsewhere puts the keyboard in the search, unless a dialog is open
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = IS_MAC ? event.metaKey : event.ctrlKey;
      if (!modifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setIsOpened(true);
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setIsOpened]);

  const handleClear = () => {
    search.onClear();
    inputRef.current?.focus();
  };

  const isHintShown = !isCollapsed && !search.query;

  return (
    <div className={SEARCH_SLOT} role="search" data-sidebar-follow="resize">
      <div
        className={SEARCH_FIELD}
        data-open={isOpen}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !isCollapsed || !isCapsuleOpen || search.query) return;
          event.stopPropagation();
          setIsOpened(false);
          triggerRef.current?.focus();
        }}
      >
        <Search
          size={16}
          aria-hidden="true"
          className={`shrink-0 ${search.query ? 'text-accent' : 'text-icon-tertiary'}`}
        />
        <button
          ref={triggerRef}
          type="button"
          className={SEARCH_TRIGGER}
          aria-label={search.label}
          aria-expanded={isOpen}
          aria-keyshortcuts={SHORTCUT_ARIA}
          tabIndex={isOpen ? -1 : 0}
          onClick={() => setIsOpened(true)}
        />
        <input
          ref={inputRef}
          type="text"
          className={`${SEARCH_INPUT} ${isHintShown ? 'pe-14' : ''}`}
          aria-label={search.label}
          aria-keyshortcuts={SHORTCUT_ARIA}
          placeholder={search.placeholder}
          value={search.query}
          inert={!isOpen}
          onChange={e => search.onChange(e.target.value)}
          onBlur={() => {
            if (!search.query) setIsOpened(false);
          }}
        />
        <span className={SEARCH_HINT} data-visible={isHintShown} aria-hidden="true">
          {SHORTCUT_HINT}
        </span>
        {search.query && (
          <IconButton
            icon={<X size={14} aria-hidden="true" />}
            onClick={handleClear}
            aria-label="Effacer la recherche"
            size="sm"
            shape="circle"
            variant="ghost"
            className={`${SEARCH_CLEAR} me-1.5`}
          />
        )}
      </div>
    </div>
  );
}
