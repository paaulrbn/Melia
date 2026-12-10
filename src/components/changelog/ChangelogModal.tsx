import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { ChangelogGroup, ChangelogRelease } from '../../types';
import { Button, IconButton } from '../ui';
import { fireConfetti } from '../../utils/confetti';
import { parseInlineMarkdown } from '../../utils/inlineMarkdown';
import * as cls from './changelogClasses';

interface ChangelogModalProps {
  readonly isOpen: boolean;
  readonly version: string;
  readonly groups: ChangelogGroup[];
  readonly onClose: () => void;
  /** Release day (YYYY-MM-DD), shown next to the version when known. */
  readonly date?: string;
  /** Earlier releases, newest first, shown folded under the current one. */
  readonly olderReleases?: readonly ChangelogRelease[];
}

type SheetState = 'closed' | 'entering' | 'open' | 'closing';

const FOCUSABLE = 'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function formatReleaseDate(iso: string): string | null {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function InlineText({ text }: { readonly text: string }) {
  return (
    <>
      {parseInlineMarkdown(text).map((token, index) => {
        const key = `${token.type}-${index}`;
        if (token.type === 'strong') return <strong key={key}>{token.value}</strong>;
        if (token.type === 'code') return <code key={key}>{token.value}</code>;
        return <span key={key}>{token.value}</span>;
      })}
    </>
  );
}

function ReleaseGroups({
  groups,
  headingLevel,
}: {
  readonly groups: readonly ChangelogGroup[];
  readonly headingLevel: 'h3' | 'h4';
}) {
  const Heading = headingLevel;
  const older = headingLevel === 'h4';
  return (
    <>
      {groups.map(group => (
        <section key={group.title} className={cls.GROUP}>
          <Heading className={older ? cls.GROUP_TITLE_OLDER : cls.GROUP_TITLE_CURRENT}>{group.title}</Heading>
          <ul className={cls.LIST}>
            {group.items.map(({ icon: Icon, text }) => (
              <li key={text} className={older ? cls.ITEM_OLDER : cls.ITEM_CURRENT}>
                <span className={older ? cls.ITEM_ICON_OLDER : cls.ITEM_ICON_CURRENT}>
                  <Icon size={older ? 14 : 17} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <InlineText text={text} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function ChangelogModal({
  isOpen,
  version,
  groups,
  onClose,
  date,
  olderReleases = [],
}: Readonly<ChangelogModalProps>) {
  const [state, setState] = useState<SheetState>(isOpen ? 'entering' : 'closed');
  const [scrollEdges, setScrollEdges] = useState({ top: true, bottom: true });
  const sheetRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const olderId = useId();
  const [showOlder, setShowOlder] = useState(false);
  const olderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = bodyRef.current;
    const older = olderRef.current;
    if (!showOlder || !body || !older) return;
    const top = body.scrollTop + older.getBoundingClientRect().top - body.getBoundingClientRect().top;
    body.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [showOlder]);

  // Follow the parent's isOpen while keeping the sheet mounted during its exit.
  if (isOpen && (state === 'closed' || state === 'closing')) {
    setState('entering');
  } else if (!isOpen && (state === 'entering' || state === 'open')) {
    setState('closing');
  }

  const mounted = state !== 'closed';

  // Entering: paint the resting pre-open scale once, then transition to open.
  useEffect(() => {
    if (state !== 'entering') return;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setState(current => (current === 'entering' ? 'open' : current)));
    });
    return () => cancelAnimationFrame(frame);
  }, [state]);

  useEffect(() => {
    if (state !== 'closing') return;
    const timer = window.setTimeout(() => {
      setState(current => (current === 'closing' ? 'closed' : current));
    }, cls.CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Remember where focus was, lock the page behind, and give focus back on unmount.
  useLayoutEffect(() => {
    if (!mounted) return;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appRoot = document.getElementById('root');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    appRoot?.setAttribute('inert', '');
    primaryRef.current?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = previousOverflow;
      appRoot?.removeAttribute('inert');
      const target = returnFocusRef.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [mounted]);

  const updateScrollEdges = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const top = body.scrollTop <= 1;
    const bottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
    setScrollEdges(prev => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  useEffect(() => {
    if (!mounted) return;
    updateScrollEdges();
    window.addEventListener('resize', updateScrollEdges);
    return () => window.removeEventListener('resize', updateScrollEdges);
  }, [mounted, updateScrollEdges]);

  // Escape closes the sheet before any other shortcut of the app sees it.
  useEffect(() => {
    if (state !== 'open' && state !== 'entering') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [state, onClose]);

  const handleTrapKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !sheetRef.current) return;
    const focusables = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      element => element.offsetParent !== null || element === document.activeElement,
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !sheetRef.current.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !sheetRef.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleContinue = () => {
    if (!prefersReducedMotion()) fireConfetti();
    onClose();
  };

  if (!mounted) return null;

  const formattedDate = date ? formatReleaseDate(date) : null;

  return createPortal(
    <div className={cls.BACKDROP} data-state={state}>
      <div
        ref={sheetRef}
        className={cls.SHEET}
        data-state={state}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={handleTrapKeyDown}
      >
        <header className={cls.HEADER} data-scrolled={!scrollEdges.top}>
          <div className={cls.HEADING}>
            <h2 id={titleId} className={cls.TITLE}>Nouveautés de Melia</h2>
            <p className={cls.META}>
              Version {version}
              {formattedDate && date && (
                <>
                  {' du '}
                  <time dateTime={date}>{formattedDate}</time>
                </>
              )}
            </p>
          </div>
          <IconButton
            icon={<X size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={onClose}
            aria-label="Fermer"
            className={cls.CLOSE_BUTTON}
            shape="circle"
            size="sm"
          />
        </header>

        <div ref={bodyRef} className={cls.BODY} onScroll={updateScrollEdges}>
          <ReleaseGroups groups={groups} headingLevel="h3" />

          {showOlder && (
            <div ref={olderRef} id={olderId} className={cls.OLDER}>
              <div className={cls.OLDER_LIST}>
                {olderReleases.map(release => {
                  const releaseDate = release.date ? formatReleaseDate(release.date) : null;
                  return (
                    <section key={release.version} className={cls.RELEASE}>
                      <h3 className={cls.RELEASE_TITLE}>
                        Version {release.version}
                        {releaseDate && release.date && (
                          <time className={cls.RELEASE_DATE} dateTime={release.date}>
                            {releaseDate}
                          </time>
                        )}
                      </h3>
                      <ReleaseGroups groups={release.groups} headingLevel="h4" />
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <footer className={cls.FOOTER} data-scrolled={!scrollEdges.bottom}>
          {olderReleases.length > 0 && (
            <button
              type="button"
              className={cls.OLDER_SUMMARY}
              aria-expanded={showOlder}
              aria-controls={olderId}
              onClick={() => setShowOlder(open => !open)}
            >
              Versions précédentes
              <ChevronDown className={cls.OLDER_CHEVRON} data-open={showOlder} size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <Button
            ref={primaryRef}
            type="button"
            variant="primary"
            size="sm"
            className={cls.PRIMARY_BUTTON}
            onClick={handleContinue}
          >
            Continuer
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
