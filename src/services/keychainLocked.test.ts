import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSavedConfig, saveConfigWhileLocked } from './secrets';

const calls: [string, unknown][] = [];
let keychain: Record<string, string> | null = null;

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string, args: unknown) => {
    calls.push([command, args]);
    if (command === 'get_secrets') {
      if (!keychain) throw 'denied';
      return keychain;
    }
    return command === 'read_legacy_secrets' ? {} : undefined;
  }),
}));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
});

const stored = () => JSON.parse(store.get('melia_config') ?? '{}');
const written = () => calls.filter(([command]) => command === 'set_secrets');

beforeEach(() => {
  calls.length = 0;
  keychain = null;
  store.clear();
  store.set('melia_secrets_migrated', '1');
  store.set('melia_config', JSON.stringify({ RADARR_BASE_URL: 'https://old' }));
});

describe('keychain refused', () => {
  it('is told apart from an empty keychain', async () => {
    expect((await loadSavedConfig()).keychainLocked).toBe(true);
    keychain = {};
    expect((await loadSavedConfig()).keychainLocked).toBe(false);
  });

  it('saves the public values only, without touching the keychain', async () => {
    const result = await saveConfigWhileLocked({ RADARR_BASE_URL: 'https://new', RADARR_API_KEY: '' });
    expect(written()).toEqual([]);
    expect(stored()).toEqual({ RADARR_BASE_URL: 'https://new' });
    expect(result).toMatchObject({ keychainLocked: true, hasUnsavedSecrets: false });
  });

  it('keeps typed secrets in memory and clear-text ones on disk', async () => {
    store.set('melia_config', JSON.stringify({ SONARR_API_KEY: 'clear' }));
    const result = await saveConfigWhileLocked({ RADARR_API_KEY: 'typed', SONARR_API_KEY: '' });
    expect(written()).toEqual([]);
    expect(stored()).toEqual({ SONARR_API_KEY: 'clear' });
    expect(result.config).toMatchObject({ RADARR_API_KEY: 'typed', SONARR_API_KEY: 'clear' });
    expect(result.hasUnsavedSecrets).toBe(true);
  });

  it('merges the keychain with the typed values once it can be read', async () => {
    keychain = { RADARR_API_KEY: 'saved', MEDIA_SERVER_PASSWORD: 'saved' };
    const result = await saveConfigWhileLocked({ RADARR_API_KEY: 'typed', MEDIA_SERVER_PASSWORD: '' });
    expect(written()).toEqual([
      ['set_secrets', { values: { RADARR_API_KEY: 'typed', MEDIA_SERVER_PASSWORD: 'saved' } }],
    ]);
    expect(result).toMatchObject({ keychainLocked: false, hasUnsavedSecrets: false });
  });
});
