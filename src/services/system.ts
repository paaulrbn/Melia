import { invoke } from '@tauri-apps/api/core';
import { AppInfo, Config, UpdateCheckResult } from '../types';
import { invokeSynced } from './runtime';

export async function getNativeConfig(): Promise<Config> {
  return invoke<Config>('get_config');
}

export async function getAppInfo(): Promise<AppInfo> {
  return invoke<AppInfo>('get_app_info');
}

export async function selectFolder(): Promise<string | null> {
  return invoke<string | null>('select_folder');
}

export async function openFolder(path: string): Promise<void> {
  await invokeSynced('open_folder', { path });
}

/** Opens the movie's Letterboxd page in the default browser. */
export async function openLetterboxd(tmdbId: number): Promise<void> {
  await invoke('open_letterboxd', { tmdbId });
}

export async function checkUpdate(): Promise<UpdateCheckResult> {
  return invoke<UpdateCheckResult>('check_update');
}

export async function installUpdate(): Promise<void> {
  await invoke('install_update');
}
