/**
 * Comparison only, never a path: folder names on disk differ from titles (":" or "?" are
 * rewritten, final dots dropped), so only letters and digits count.
 */
export function titleKey(title: string): string {
  return title
    .normalize('NFKC')
    .toLocaleLowerCase('fr')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

export function sameTitle(a: string, b: string): boolean {
  const keyA = titleKey(a);
  const keyB = titleKey(b);
  // A title made of punctuation has no key: it must match as it is
  if (!keyA || !keyB) return a.trim().toLowerCase() === b.trim().toLowerCase();
  return keyA === keyB;
}

const YEAR_SUFFIX = /\((\d{4})\)$/;

/** "Doctor Who (2005)" into its name and its year. */
export function splitTitleYear(name: string): { base: string; year?: number } {
  const trimmed = name.trim();
  const match = YEAR_SUFFIX.exec(trimmed);
  if (!match) return { base: trimmed };
  return { base: trimmed.slice(0, match.index).trim(), year: Number(match[1]) };
}

/** The title without any year: Sonarr puts one in some titles, folders add another. */
export function bareTitle(name: string): string {
  let current = splitTitleYear(name);
  while (current.year !== undefined && current.base) current = splitTitleYear(current.base);
  return current.base || name.trim();
}

interface NamedSeries {
  readonly id: number;
  readonly title: string;
  readonly year?: number;
}

/**
 * The series a folder name or a title stands for, or nothing when in doubt: a year must
 * agree, and without one the name must fit a single series.
 */
export function findSeriesByName<T extends NamedSeries>(name: string, seriesList: readonly T[]): T | undefined {
  const { base, year } = splitTitleYear(name);
  const candidates = seriesList.filter(s => sameTitle(bareTitle(s.title), bareTitle(base)));
  const only = <U>(list: U[]): U | undefined => (list.length === 1 ? list[0] : undefined);
  if (year === undefined) return only(candidates);

  const sameYear = candidates.filter(s => s.year === year);
  if (sameYear.length > 0) return only(sameYear) ?? only(sameYear.filter(s => sameTitle(s.title, base)));

  const yearInTitle = candidates.filter(s => splitTitleYear(s.title).year === year);
  if (yearInTitle.length > 0) return only(yearInTitle);

  const single = only(candidates);
  return single && !single.year && splitTitleYear(single.title).year === undefined ? single : undefined;
}

/** The series of a download or queue entry: its id when it has one, else its title. */
export function resolveSeriesForEntry<T extends NamedSeries>(
  entry: { readonly title?: string; readonly seriesId?: number },
  seriesList: readonly T[]
): T | undefined {
  if (entry.seriesId) return seriesList.find(s => s.id === entry.seriesId);
  return findSeriesByName(entry.title ?? '', seriesList);
}
