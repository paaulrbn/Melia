import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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
/** Gap kept between the open field and the window's edge. */
const OPEN_SEARCH_GAP = 12;
/** Closed capsule: the magnifier alone, as high as the tabs (h-9). */
const CLOSED_SEARCH_WIDTH = 36;
/** Gaps around the tabs folded into their menu button: margins of the capsule and of the slot. */
const FOLDED_TABS_SPACE = 36 + 24 + 4;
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

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchOpen = useMemo(() => ({ isOpen: isSearchOpen, setIsOpen: setIsSearchOpen }), [isSearchOpen]);

  return (
    <SearchOpenContext value={searchOpen}>
      <header
        className={TOPBAR}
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

function PageSearch({ search, isCollapsed }: Readonly<{ search: PageToolbarSearch; isCollapsed: boolean }>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const [isOpened, setIsOpened] = useState(false);
  const [openWidth, setOpenWidth] = useState<number>();
  // The field is a plain text field while the sidebar is docked; hidden, a capsule that stays
  // open as long as it holds a search
  const isOpen = !isCollapsed || isOpened || search.query !== '';

  useEffect(() => {
    if (isCollapsed && isOpened) inputRef.current?.focus();
  }, [isCollapsed, isOpened]);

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
  }, []);

  // Open capsule: up to the maximum width, but never into the window bar
  useLayoutEffect(() => {
    if (!isCollapsed || !isOpen) return;
    const measure = () => {
      const slot = slotRef.current;
      if (!slot) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const maxWidth = parseFloat(getComputedStyle(slot).getPropertyValue('--search-max-width')) * rem;
      const header = slot.closest('header');
      const lead = header?.querySelector('.topbar-lead');
      if (!header || !lead) return;
      const bounds = header.getBoundingClientRect();
      const leadEnd = lead.getBoundingClientRect().right;
      // The tabs, folded, and the field are centred together: the same room on both sides
      const room = bounds.width - 2 * (leadEnd - bounds.left + OPEN_SEARCH_GAP) - FOLDED_TABS_SPACE;
      setOpenWidth(Math.max(CLOSED_SEARCH_WIDTH, Math.min(maxWidth, room)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isCollapsed, isOpen]);

  // The capsule grows and shrinks on its own clock; the sidebar slide drives the field itself
  const width = isOpen ? (openWidth ?? CLOSED_SEARCH_WIDTH) : CLOSED_SEARCH_WIDTH;
  const previousWidth = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const before = previousWidth.current;
    previousWidth.current = isCollapsed ? width : undefined;
    if (!isCollapsed || !before || !width || before === width) return;
    const timing = motionTiming('search-morph');
    if (!timing) return;
    fieldRef.current?.animate([{ width: `${before}px` }, { width: `${width}px` }], timing);
    // The slot is what the columns see: nothing while closed, the field's width once open
    const slotBefore = before > CLOSED_SEARCH_WIDTH ? before : 0;
    const slotAfter = width > CLOSED_SEARCH_WIDTH ? width : 0;
    slotRef.current?.animate([{ width: `${slotBefore}px` }, { width: `${slotAfter}px` }], timing);
  }, [isCollapsed, width]);

  const { setIsOpen: setSearchOpen } = useContext(SearchOpenContext);
  useEffect(() => {
    setSearchOpen(isCollapsed && isOpen);
    return () => setSearchOpen(false);
  }, [isCollapsed, isOpen, setSearchOpen]);

  const handleClear = () => {
    search.onClear();
    inputRef.current?.focus();
  };

  const isHintShown = !isCollapsed && !search.query;

  return (
    <div
      ref={slotRef}
      className={SEARCH_SLOT}
      role="search"
      data-sidebar-follow="resize"
      style={{ '--search-width': `${width}px`, '--search-slot': isOpen ? `${width}px` : '0px' } as CSSProperties}
    >
      <div
        ref={fieldRef}
        className={SEARCH_FIELD}
        data-open={isOpen}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !isCollapsed || !isOpened || search.query) return;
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
          className={`${SEARCH_INPUT} ${isHintShown && isOpen ? 'pe-14' : ''}`}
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
