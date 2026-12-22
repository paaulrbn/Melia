import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Series } from '../../types';
import { getImageUrl } from '../../utils/media';
import { TransferBar, type TransferState } from '../ui';
import { DownloadThumb } from './DownloadRow';
import { PresenceList, type PresenceItem } from './PresenceList';
import {
  DL_ACTION,
  DL_ACTIONS,
  DL_BAR,
  DL_DETAIL,
  DL_EPISODES,
  DL_GROUP_BAR,
  DL_GROUP_BAR_INNER,
  DL_GROUP_CHEVRON,
  DL_GROUP_PANEL,
  DL_GROUP_PANEL_INNER,
  DL_SLOT_EPISODE,
  DL_TEXT,
  DL_TITLE_TEXT,
  rowClasses,
  titleClasses,
} from './downloadClasses';

interface SeriesGroupProps {
  readonly seriesTitle: string;
  readonly seriesObj?: Series;
  /** `trigger`: the title button, which takes the focus back when the series page closes */
  readonly onSelectSeries?: (series: Series, trigger?: HTMLElement) => void;
  readonly episodes: readonly PresenceItem[];
  /** Under the title, short: "3 épisodes" */
  readonly summary: string;
  /** Progress of the whole series, shown only while the group is folded (the episodes carry
   *  their own bars when it is open); null while waiting, undefined when nothing moves */
  readonly progress?: number | null;
  readonly state?: TransferState;
  /** Buttons that act on the whole group, before the chevron */
  readonly actions?: ReactNode;
  /** Open on first render (something in progress) */
  readonly defaultOpen: boolean;
}

/**
 * Several episodes of one series (a lone episode is a single row, see DownloadsView): the
 * whole row opens the series page (title button stretched over it, like a movie), the round
 * chevron button alone shows or hides the episodes. One bar per element: the series row has
 * its own only while folded, open it gives way to the bars of its episodes. The list grows
 * and folds through its height (grid rows 0fr to 1fr) and is inert while closed.
 */
export function SeriesGroup({
  seriesTitle,
  seriesObj,
  onSelectSeries,
  episodes,
  summary,
  progress,
  state = 'active',
  actions,
  defaultOpen,
}: Readonly<SeriesGroupProps>) {
  const [open, setOpen] = useState(defaultOpen);
  const titleId = useId();
  const detailId = useId();
  const panelId = useId();
  const posterUrl = seriesObj ? getImageUrl(seriesObj, 'poster') : null;
  const toggleLabel = open ? 'Masquer les épisodes' : 'Afficher les épisodes';

  // A series no longer in the library (still in the server queue) has no page to open
  const canOpen = seriesObj !== undefined && onSelectSeries !== undefined;

  return (
    <div className="group" data-open={open ? 'true' : 'false'}>
      <div className={rowClasses(canOpen, false)} data-state={state}>
        <DownloadThumb src={posterUrl} kind="series" />
        <div className={DL_TEXT}>
          {canOpen ? (
            <button
              type="button"
              className={titleClasses(false, false, true)}
              id={titleId}
              aria-describedby={detailId}
              title="Voir la fiche de la série"
              data-series-id={seriesObj.id}
              onClick={event => onSelectSeries(seriesObj, event.currentTarget)}
            >
              <span className={DL_TITLE_TEXT}>{seriesTitle}</span>
            </button>
          ) : (
            <p className={titleClasses(false, false, false)} id={titleId}>
              <span className={DL_TITLE_TEXT}>{seriesTitle}</span>
            </p>
          )}
          <p className={DL_DETAIL} id={detailId}>
            <span>{summary}</span>
          </p>
          {progress !== undefined && (
            <div className={DL_GROUP_BAR} inert={open}>
              <div className={DL_GROUP_BAR_INNER}>
                <TransferBar className={DL_BAR} value={progress} state={state} labelledBy={titleId} />
              </div>
            </div>
          )}
        </div>
        <div className={DL_ACTIONS}>
          {actions}
          <button
            type="button"
            className={DL_ACTION}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={() => setOpen(value => !value)}
          >
            <ChevronDown className={DL_GROUP_CHEVRON} size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={DL_GROUP_PANEL} id={panelId} inert={!open}>
        <div className={DL_GROUP_PANEL_INNER}>
          <PresenceList
            items={episodes}
            className={DL_EPISODES}
            slotClassName={DL_SLOT_EPISODE}
            aria-label={`Épisodes de ${seriesTitle}`}
          />
        </div>
      </div>
    </div>
  );
}
