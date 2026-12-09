import type { ReactNode } from 'react';
import {
  SIDEBAR_COUNT,
  SIDEBAR_LINK_LABEL,
  SIDEBAR_TREE,
  sidebarLinkIconClass,
  sidebarSublinkClass,
} from './layoutClasses';

/** One section of a library screen, as the sidebar lists it. */
export interface LibraryGroupItem<K extends string = string> {
  readonly key: K;
  readonly title: string;
  readonly count: number;
}

interface LibraryGroupTreeProps<K extends string> {
  readonly groups: readonly LibraryGroupItem<K>[];
  readonly icons: Readonly<Record<K, ReactNode>>;
  /** Group being read on its screen; null elsewhere. */
  readonly activeKey: K | null;
  readonly onSelect: (key: K) => void;
  /** Name of the list for screen readers ("Groupes de films"). */
  readonly label: string;
  /** What the groups hold, for the name of each button ("film" / "films"). */
  readonly noun: { readonly one: string; readonly many: string };
}

/**
 * Sections of a library screen (movies, series) listed under its sidebar entry, each
 * with its icon. The group on screen is highlighted like any selected row.
 */
export function LibraryGroupTree<K extends string>({
  groups,
  icons,
  activeKey,
  onSelect,
  label,
  noun,
}: Readonly<LibraryGroupTreeProps<K>>) {
  return (
    <ul className={SIDEBAR_TREE} aria-label={label}>
      {groups.map(group => {
        const isCurrent = group.key === activeKey;
        return (
          <li key={group.key}>
            <button
              type="button"
              className={sidebarSublinkClass(isCurrent)}
              aria-current={isCurrent ? 'true' : undefined}
              aria-label={`${group.title}, ${group.count} ${group.count > 1 ? noun.many : noun.one}`}
              onClick={() => onSelect(group.key)}
            >
              <span className={sidebarLinkIconClass(isCurrent)} aria-hidden="true">{icons[group.key]}</span>
              <span className={SIDEBAR_LINK_LABEL}>{group.title}</span>
              <span className={SIDEBAR_COUNT}>{group.count}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
