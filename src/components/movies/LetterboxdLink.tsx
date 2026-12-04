import { ArrowUpRight } from 'lucide-react';
import { openLetterboxd } from '../../services/system';
import { DETAIL_LINK, DETAIL_LINK_MARK } from '../media/mediaDetailClasses';

interface LetterboxdLinkProps {
  readonly tmdbId?: number;
}

/** Letterboxd's mark, its three dots in their own colours (a brand logo, not an icon). */
function LetterboxdMark() {
  return (
    <svg className={DETAIL_LINK_MARK} width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
      <circle cx="4" cy="4" r="4" fill="#ff8000" />
      <circle cx="11" cy="4" r="4" fill="#00e054" />
      <circle cx="18" cy="4" r="4" fill="#40bcf4" />
    </svg>
  );
}

/** Last fact of a movie page: opens its Letterboxd page in the browser. */
export function LetterboxdLink({ tmdbId }: Readonly<LetterboxdLinkProps>) {
  if (!tmdbId) return null;
  return (
    <li>
      <button
        type="button"
        className={DETAIL_LINK}
        onClick={() => void openLetterboxd(tmdbId).catch(() => undefined)}
        aria-label="Voir sur Letterboxd, dans le navigateur"
      >
        <LetterboxdMark />
        Letterboxd
        <ArrowUpRight size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
