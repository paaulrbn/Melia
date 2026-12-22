import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../types';
import { renderHook } from '../test/reactHooks';
import { keepTmdbKey } from '../services/secrets';
import { useConfig } from './useConfig';

vi.mock('react', () => import('../test/reactHooks'));

let keychain: Config = {};
let isRefused = true;
const written: Config[] = [];
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string, args: { values: Config }) => {
    if (command === 'set_secrets') {
      written.push(args.values);
      keychain = args.values;
      return;
    }
    if (command === 'get_secrets') {
      if (isRefused) throw 'denied';
      return keychain;
    }
    return command === 'read_legacy_secrets' || command === 'get_config' ? {} : undefined;
  }),
}));

let imported: Config = {};
vi.mock('../services/crypto', () => ({ decryptConfigPayload: vi.fn(async () => imported) }));
let openLink: (urls: string[]) => void = () => {};
vi.mock('@tauri-apps/plugin-deep-link', () => ({
  getCurrent: async () => null,
  onOpenUrl: async (handler: (urls: string[]) => void) => {
    openLink = handler;
    return () => {};
  },
}));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
});

const saved = { RADARR_API_KEY: 'saved', TMDB_API_KEY: 'tmdb', MEDIA_SERVER_PASSWORD: 'pass' };
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

async function mountLocked() {
  const hook = renderHook(useConfig);
  await settle();
  expect(hook.current().keychainLocked).toBe(true);
  return hook;
}

async function save(hook: Awaited<ReturnType<typeof mountLocked>>, typed: Config = {}) {
  hook.current().startEditing();
  hook.current().setEditingConfig({ ...hook.current().editingConfig, ...typed });
  hook.current().saveConfig();
  await settle();
}

async function importConfig(hook: Awaited<ReturnType<typeof mountLocked>>, values: Config) {
  imported = values;
  openLink(['melia://config?data=a:b:c:d']);
  hook.current().setConfigPassword('x');
  await hook.current().handleDecrypt();
}

beforeEach(() => {
  keychain = { ...saved };
  isRefused = true;
  written.length = 0;
  store.clear();
  store.set('melia_secrets_migrated', '1');
  store.set('melia_config', JSON.stringify({ RADARR_BASE_URL: 'https://radarr' }));
});

describe('keychain refused, through the settings', () => {
  it('writes nothing to it and loses no key once access comes back', async () => {
    const hook = await mountLocked();
    await save(hook);
    expect(written).toEqual([]);
    expect(hook.current().hasUnsavedSecrets).toBe(false);

    await save(hook, { RADARR_API_KEY: 'typed' });
    expect(written).toEqual([]);
    expect(hook.current().hasUnsavedSecrets).toBe(true);
    expect(hook.current().config.RADARR_API_KEY).toBe('typed');

    await hook.current().retryKeychain();
    expect(written).toEqual([]);

    isRefused = false;
    await hook.current().retryKeychain();
    expect(keychain).toEqual({ ...saved, RADARR_API_KEY: 'typed' });
    expect(hook.current().keychainLocked).toBe(false);
  });

  it('loads the saved keys on retry when nothing was typed', async () => {
    const hook = await mountLocked();
    isRefused = false;
    await hook.current().retryKeychain();
    expect(written).toEqual([]);
    expect(hook.current().config).toMatchObject(saved);
  });

  it('accepts an import, which replaces the keys', async () => {
    const hook = await mountLocked();
    await importConfig(hook, { RADARR_API_KEY: 'new' });
    expect(written).toEqual([{ RADARR_API_KEY: 'new' }]);
    expect(hook.current().keychainLocked).toBe(false);
  });

  it('keeps the TMDB key, and only it, through an import once the keychain answers', async () => {
    const hook = await mountLocked();
    isRefused = false;
    await importConfig(hook, { RADARR_API_KEY: 'new', TMDB_API_KEY: '' });
    expect(written).toEqual([{ RADARR_API_KEY: 'new', TMDB_API_KEY: 'tmdb' }]);
  });
});

describe('TMDB key of an import', () => {
  it('prefers the imported one, then the current one', async () => {
    expect(await keepTmdbKey({ TMDB_API_KEY: 'new' }, saved, false)).toEqual({ TMDB_API_KEY: 'new' });
    expect(await keepTmdbKey({}, saved, false)).toEqual({ TMDB_API_KEY: 'tmdb' });
    expect(await keepTmdbKey({}, {}, false)).toEqual({});
  });

  it('keeps the one in memory when the keychain stays refused', async () => {
    expect(await keepTmdbKey({}, { TMDB_API_KEY: 'typed' }, true)).toEqual({ TMDB_API_KEY: 'typed' });
  });
});
