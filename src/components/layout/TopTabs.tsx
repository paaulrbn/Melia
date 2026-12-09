import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Menu } from 'lucide-react';
import { TabType } from '../../types';
import { PAGE_ORDER, PAGE_TITLES } from './navigation';
import {
  TOP_TAB,
  TOP_TAB_COUNT,
  TOP_TABS,
  TOP_TABS_LIST,
  TOP_TABS_MENU,
  TOP_TABS_MENU_ITEM,
  TOP_TABS_MENU_PANEL,
  TOP_TABS_PILL,
} from './layoutClasses';
import { motionTiming } from '../../utils/motion';
import { SearchOpenContext } from './searchState';

/** Width of the capsule folded into its menu button: the magnifier capsule's, as high as it is. */
const FOLDED_WIDTH = 36;

interface TopTabsProps {
  /** Sidebar hidden: the tabs take its place in the top row. */
  readonly isShown: boolean;
  readonly activeTab: TabType;
  readonly onSelectTab: (tab: TabType) => void;
  readonly activeDownloadCount: number;
  /** Sidebar that takes over when the tabs hide: keyboard focus moves to its current entry. */
  readonly sidebarId: string;
}

/**
 * Main pages as a floating glass capsule in the top row, shown while the sidebar is hidden.
 * Same destinations and active page as the sidebar (its movie groups stay there). Kept
 * mounted so it can fade out; hidden, it is inert, so out of the tab order and of the
 * accessibility tree. The active page is marked by a pill that slides between tabs.
 * While the search is open, the capsule folds into a menu button that lists the pages.
 */
export function TopTabs({
  isShown,
  activeTab,
  onSelectTab,
  activeDownloadCount,
  sidebarId,
}: Readonly<TopTabsProps>) {
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasShownRef = useRef(isShown);
  const hasActiveDownloads = activeDownloadCount > 0;
  const { isOpen: isSearchOpen } = useContext(SearchOpenContext);
  const isFolded = isShown && isSearchOpen;
  const fullWidthRef = useRef<number | undefined>(undefined);
  const wasFoldedRef = useRef(false);
  const [menuPosition, setMenuPosition] = useState<{ left: number; top: number }>();

  // Folds and unfolds on its own clock, from the width it had
  useLayoutEffect(() => {
    const nav = navRef.current;
    const wasFolded = wasFoldedRef.current;
    wasFoldedRef.current = isFolded;
    if (!nav) return;
    if (!isFolded) fullWidthRef.current = nav.offsetWidth;
    if (wasFolded === isFolded || !isShown || !fullWidthRef.current) return;
    const timing = motionTiming('search-morph');
    if (!timing) return;
    const full = `${fullWidthRef.current}px`;
    const folded = `${FOLDED_WIDTH}px`;
    nav.animate({ width: isFolded ? [full, folded] : [folded, full] }, timing);
  }, [isFolded, isShown]);

  // Tab widths change while unfolded (fonts loaded, download count): remembered for the next fold
  useEffect(() => {
    const list = navRef.current?.querySelector('.top-tabs-list');
    if (!list || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (!wasFoldedRef.current && navRef.current) fullWidthRef.current = navRef.current.offsetWidth;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  const [isMenuClosing, setIsMenuClosing] = useState(false);
  const closeMenu = useCallback(() => setIsMenuClosing(true), []);
  const isMenuOpen = isFolded && menuPosition !== undefined && !isMenuClosing;

  useEffect(() => {
    if (!isMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!navRef.current?.contains(target) && !menuRef.current?.contains(target)) closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeMenu();
      menuButtonRef.current?.focus();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isMenuOpen, closeMenu]);

  // Folded back into tabs: the menu goes at once, with nothing left to leave from
  useEffect(() => {
    if (isFolded) return;
    setMenuPosition(undefined);
    setIsMenuClosing(false);
  }, [isFolded]);

  const openMenu = () => {
    const nav = navRef.current;
    if (!nav) return;
    if (menuPosition && !isMenuClosing) {
      closeMenu();
      return;
    }
    setIsMenuClosing(false);
    setMenuPosition({ left: nav.offsetLeft, top: nav.offsetTop + nav.offsetHeight + 6 });
  };

  /** Puts the pill under the active tab; without `animate`, in place before the next paint. */
  const placePill = useCallback((animate: boolean) => {
    const nav = navRef.current;
    const pill = pillRef.current;
    const tab = nav?.querySelector<HTMLElement>('.top-tab[aria-current="page"]');
    if (!pill || !tab) return;
    const apply = () => {
      pill.style.transform = `translateX(${tab.offsetLeft}px)`;
      pill.style.width = `${tab.offsetWidth}px`;
    };
    if (animate) {
      apply();
      return;
    }
    pill.style.transition = 'none';
    apply();
    void pill.offsetWidth;
    pill.style.transition = '';
  }, []);

  // The pill slides only between two tabs on screen; when the tabs come in, it is
  // already under the active one and fades in with them
  useLayoutEffect(() => {
    const wasShown = wasShownRef.current;
    wasShownRef.current = isShown;
    placePill(wasShown && isShown);

    // Hidden while a tab had the keyboard (Cmd+B): the sidebar's current entry takes it
    const nav = navRef.current;
    if (wasShown && !isShown && nav?.contains(document.activeElement)) {
      document
        .getElementById(sidebarId)
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.focus({ preventScroll: true });
    }
  }, [activeTab, isShown, placePill, sidebarId]);

  // Tab widths change (fonts loaded, download count): the pill follows without sliding
  useEffect(() => {
    const list = navRef.current?.querySelector('.top-tabs-list');
    if (!list || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => placePill(false));
    observer.observe(list);
    return () => observer.disconnect();
  }, [placePill]);

  return (
    <>
      <nav
        ref={navRef}
        className={TOP_TABS}
        aria-label="Navigation principale"
        data-shown={isShown ? 'true' : 'false'}
        data-compact={isFolded ? 'true' : 'false'}
        inert={!isShown}
        style={isFolded ? { width: FOLDED_WIDTH } : undefined}
      >
        <span ref={pillRef} className={TOP_TABS_PILL} aria-hidden="true" />
        <button
          ref={menuButtonRef}
          type="button"
          className={TOP_TABS_MENU}
          aria-label="Menu de navigation"
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          tabIndex={isFolded ? 0 : -1}
          inert={!isFolded}
          onClick={openMenu}
        >
          <Menu size={16} aria-hidden="true" />
        </button>
        <ul className={TOP_TABS_LIST}>
          {PAGE_ORDER.map((tab, index) => {
            const isActive = tab === activeTab;
            const showsCount = tab === 'downloads' && hasActiveDownloads;
            return (
              <li key={tab}>
                <button
                  type="button"
                  className={TOP_TAB}
                  style={{ '--tab-index': index } as CSSProperties}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={
                    showsCount ? `${PAGE_TITLES[tab]}, ${activeDownloadCount} en cours` : undefined
                  }
                  onClick={() => onSelectTab(tab)}
                >
                  <span>{PAGE_TITLES[tab]}</span>
                  {showsCount && (
                    <span className={TOP_TAB_COUNT} aria-hidden="true">
                      {activeDownloadCount}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {isFolded && menuPosition && (
        <ul
          ref={menuRef}
          className={TOP_TABS_MENU_PANEL}
          role="menu"
          aria-label="Navigation principale"
          style={menuPosition}
          data-state={isMenuClosing ? 'closing' : 'open'}
          onAnimationEnd={() => {
            if (!isMenuClosing) return;
            setMenuPosition(undefined);
            setIsMenuClosing(false);
          }}
        >
          {PAGE_ORDER.map(tab => (
            <li key={tab} role="none">
              <button
                type="button"
                role="menuitem"
                className={`${TOP_TABS_MENU_ITEM} w-full`}
                aria-current={tab === activeTab ? 'page' : undefined}
                onClick={() => {
                  closeMenu();
                  onSelectTab(tab);
                }}
              >
                <span>{PAGE_TITLES[tab]}</span>
                {tab === 'downloads' && hasActiveDownloads && (
                  <span className={TOP_TAB_COUNT} aria-hidden="true">
                    {activeDownloadCount}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
