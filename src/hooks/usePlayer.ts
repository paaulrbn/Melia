import { useCallback, useEffect, useState } from 'react';
import type { PlayerApp } from '../types';
import { listPlayers, pickPlayer, playVideo } from '../services/player';
import { syncPlayer } from '../services/runtime';
import { STORAGE_KEYS } from '../utils/constants';

/** "/Applications/Infuse 7.app" → "Infuse 7", "C:\…\vlc.exe" → "vlc" */
export function playerName(path: string): string {
  const file = path.split(/[\\/]/).filter(Boolean).pop() ?? path;
  return file.replace(/\.(app|exe)$/i, '');
}

function errorText(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return 'Erreur inconnue';
}

function savePlayer(path: string) {
  if (path) localStorage.setItem(STORAGE_KEYS.PLAYER, path);
  else localStorage.removeItem(STORAGE_KEYS.PLAYER);
}

/** Video player chosen in the settings (empty: automatic) and playback with error reporting. */
export function usePlayer() {
  const [player, setPlayer] = useState(() => localStorage.getItem(STORAGE_KEYS.PLAYER) ?? '');
  const [players, setPlayers] = useState<PlayerApp[] | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);

  useEffect(() => {
    listPlayers()
      .then(setPlayers)
      .catch(() => setPlayers([]));
    const saved = localStorage.getItem(STORAGE_KEYS.PLAYER) ?? '';
    if (!saved) return;
    syncPlayer(saved).catch(() => {
      savePlayer('');
      setPlayer('');
      setPlayerError(`${playerName(saved)} est introuvable, Melia choisit le lecteur automatiquement.`);
    });
  }, []);

  const choosePlayer = useCallback(async (path: string) => {
    try {
      await syncPlayer(path);
    } catch (error) {
      setPlayerError(errorText(error));
      return;
    }
    savePlayer(path);
    setPlayer(path);
    setPlayerError(null);
  }, []);

  const chooseOtherPlayer = useCallback(async () => {
    const path = await pickPlayer().catch(() => null);
    if (path) await choosePlayer(path);
  }, [choosePlayer]);

  const play = useCallback((pathOrUrl: string) => {
    setPlayError(null);
    playVideo(pathOrUrl).catch(error => setPlayError(errorText(error)));
  }, []);

  return {
    player,
    players,
    playerError,
    choosePlayer,
    chooseOtherPlayer,
    play,
    playError,
    clearPlayError: () => setPlayError(null),
  };
}
