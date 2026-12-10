import { ChevronsUpDown } from 'lucide-react';
import type { PlayerApp } from '../../types';
import { playerName } from '../../hooks/usePlayer';
import { PICKER, PICKER_SELECT, PICKER_VALUE, ROW, ROW_DETAIL, ROW_LABEL, ROW_TEXT } from './settingsClasses';

const OTHER = '__other__';

interface PlayerPickerProps {
  /** Chosen player path, empty for the automatic choice */
  readonly value: string;
  /** Players found on the computer, null while looking */
  readonly players: readonly PlayerApp[] | null;
  readonly error: string | null;
  readonly isMac: boolean;
  readonly onChange: (path: string) => void;
  readonly onPickOther: () => void;
}

export function PlayerPicker({
  value,
  players,
  error,
  isMac,
  onChange,
  onPickOther,
}: Readonly<PlayerPickerProps>) {
  const found = players ?? [];
  const isLoading = players === null;
  const automatic = found.length > 0 ? `Automatique (${found[0].name})` : 'Automatique';
  const custom = value && !found.some(player => player.path === value) ? value : null;

  let shown = automatic;
  if (isLoading) shown = 'Recherche…';
  else if (value) shown = found.find(player => player.path === value)?.name ?? playerName(value);

  let note: string | null = error;
  if (!note && !isLoading && found.length === 0 && !value) {
    note = isMac
      ? 'Aucun lecteur trouvé. Installez IINA, VLC ou mpv, ou choisissez une application.'
      : 'Aucun lecteur trouvé. Installez VLC ou mpv, ou choisissez une application.';
  }

  return (
    <div className={ROW.wrap}>
      <div className={ROW_TEXT}>
        <label className={ROW_LABEL} htmlFor="settings-player">
          Lecteur vidéo
        </label>
        {note && (
          <span className={ROW_DETAIL} data-tone={error ? 'error' : undefined} id="settings-player-note">
            {note}
          </span>
        )}
      </div>
      <div className="ms-auto w-60 max-w-full">
        <div className={PICKER} data-disabled={isLoading ? '' : undefined}>
          <span className={PICKER_VALUE} aria-hidden="true">
            {shown}
          </span>
          <ChevronsUpDown className="flex-none text-icon-secondary" size={16} aria-hidden="true" />
          <select
            id="settings-player"
            className={PICKER_SELECT}
            value={value}
            disabled={isLoading}
            aria-busy={isLoading || undefined}
            aria-describedby={note ? 'settings-player-note' : undefined}
            onChange={e => {
              if (e.target.value === OTHER) onPickOther();
              else onChange(e.target.value);
            }}
          >
            <option value="">{automatic}</option>
            {found.map(player => (
              <option key={player.path} value={player.path}>
                {player.name}
              </option>
            ))}
            {custom && <option value={custom}>{playerName(custom)}</option>}
            <option value={OTHER}>Autre application…</option>
          </select>
        </div>
      </div>
    </div>
  );
}
