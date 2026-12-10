import { invoke } from '@tauri-apps/api/core';
import type { PlayerApp } from '../types';
import { invokeSynced } from './runtime';

export async function playVideo(pathOrUrl: string): Promise<void> {
  await invokeSynced('play_video', { url: pathOrUrl });
}

export function listPlayers(): Promise<PlayerApp[]> {
  return invoke<PlayerApp[]>('list_players');
}

export function pickPlayer(): Promise<string | null> {
  return invoke<string | null>('pick_player');
}
