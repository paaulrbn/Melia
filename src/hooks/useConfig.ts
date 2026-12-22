import { useState, useEffect, useCallback } from 'react';
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link';
import { Config } from '../types';
import { getNativeConfig } from '../services/system';
import { decryptConfigPayload } from '../services/crypto';
import {
  keepTmdbKey,
  loadSavedConfig,
  mergeEnteredConfig,
  persistConfig,
  saveConfigWhileLocked,
} from '../services/secrets';
import { syncApiConfig } from '../services/runtime';

export function useConfig() {
  const [config, setConfig] = useState<Config>({});
  const [editingConfig, setEditingConfig] = useState<Config>({});
  const [isEditingConfig, setIsEditingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);
  const [keychainWarning, setKeychainWarning] = useState<string | null>(null);

  const warnIfStoredInClear = (storedInClear: string[]) => {
    setKeychainWarning(
      storedInClear.length > 0
        ? 'Le trousseau du système est indisponible : les clés et mots de passe sont enregistrés en clair sur cet appareil.'
        : null
    );
  };

  // The keychain refused to be read: saving must not overwrite what it holds
  const [keychainLocked, setKeychainLocked] = useState(false);
  const [hasUnsavedSecrets, setHasUnsavedSecrets] = useState(false);

  // Deep link prompt state
  const [showConfigPrompt, setShowConfigPrompt] = useState(false);
  const [configPayload, setConfigPayload] = useState<string | null>(null);
  const [configPassword, setConfigPassword] = useState('');
  const [configError, setConfigError] = useState<string | null>(null);
  // False until the saved settings (keychain included) have been read once
  const [configLoaded, setConfigLoaded] = useState(false);

  const handleDeepLink = useCallback((urls: string[]) => {
    for (const urlStr of urls) {
      if (urlStr.startsWith('melia://config')) {
        try {
          const parts = urlStr.split('?data=');
          if (parts.length > 1) {
            let payloadStr = decodeURIComponent(parts[1]).trimEnd();
            while (payloadStr.endsWith('/')) {
              payloadStr = payloadStr.slice(0, -1).trimEnd();
            }
            setConfigPayload(payloadStr);
            setShowConfigPrompt(true);
            setConfigError(null);
            setConfigPassword('');
          }
        } catch (_e) {
          // ignore
        }
      }
    }
  }, []);

  const handleDecrypt = async () => {
    if (!configPayload || !configPassword) return;
    try {
      const decrypted = await decryptConfigPayload(configPayload, configPassword);
      const parsedConfig = await keepTmdbKey(decrypted, config, keychainLocked);
      warnIfStoredInClear(await persistConfig(parsedConfig));
      // An import replaces everything, so there is nothing left to protect
      setKeychainLocked(false);
      setHasUnsavedSecrets(false);
      setConfig(parsedConfig);
      setEditingConfig(parsedConfig);
      setShowConfigPrompt(false);
      setConfigPayload(null);
    } catch (e: unknown) {
      const message = e instanceof Error && e.message ? e.message : 'Mot de passe incorrect ou données corrompues.';
      setConfigError(`Erreur: ${message}`);
    }
  };

  const handleCancelPrompt = () => {
    setShowConfigPrompt(false);
    setConfigPayload(null);
    setConfigPassword('');
    setConfigError(null);
  };

  const loadConfig = useCallback(async () => {
    let conf: Config = {};
    try {
      const saved = await loadSavedConfig();
      conf = saved.config;
      setKeychainLocked(saved.keychainLocked);
    } catch (_e) {
      // ignore
    }

    if (Object.keys(conf).length === 0) {
      try {
        conf = await getNativeConfig();
      } catch (_e) {
        // ignore
      }
    }

    setConfig(conf);
    setEditingConfig(conf);
    setConfigLoaded(true);
  }, []);

  useEffect(() => {
    void loadConfig();

    getCurrent()
      .then(urls => {
        if (urls && urls.length > 0) {
          handleDeepLink(urls);
        }
      })
      .catch(() => {});

    let unlistenDeepLink: (() => void) | undefined;
    onOpenUrl(urls => {
      handleDeepLink(urls);
    })
      .then(unlisten => {
        unlistenDeepLink = unlisten;
      })
      .catch(() => {});

    return () => {
      if (unlistenDeepLink) unlistenDeepLink();
    };
  }, [handleDeepLink, loadConfig]);

  // Radarr/Sonarr/media settings are held by Rust; push them on every change.
  // Declared before the library hooks' effects so requests never run with stale settings.
  useEffect(() => {
    void syncApiConfig(config);
  }, [config]);

  const saveLocked = async (entered: Config) => {
    const result = await saveConfigWhileLocked(entered);
    setKeychainLocked(result.keychainLocked);
    setHasUnsavedSecrets(result.hasUnsavedSecrets);
    warnIfStoredInClear(result.storedInClear);
    setConfig(result.config);
    // Keeps what may have been typed since
    setEditingConfig(typed => mergeEnteredConfig(result.config, typed));
  };

  const retryKeychain = async () => {
    // Secrets saved while locked are still only in memory: save them rather than reload over them
    if (hasUnsavedSecrets) {
      await saveLocked(config);
      return;
    }
    const saved = await loadSavedConfig();
    if (saved.keychainLocked) return;
    setKeychainLocked(false);
    setConfig(saved.config);
    setEditingConfig(typed => (isEditingConfig ? mergeEnteredConfig(saved.config, typed) : saved.config));
  };

  const saveConfig = () => {
    const newConfig = { ...config, ...editingConfig };
    setConfig(newConfig);
    // Pushed right away: callers reload the libraries in the same handler, before effects run
    void syncApiConfig(newConfig);
    if (keychainLocked) void saveLocked(newConfig);
    else void persistConfig(newConfig).then(warnIfStoredInClear);
    setConfigSaved(true);
    setIsEditingConfig(false);
    setTimeout(() => setConfigSaved(false), 2000);
  };

  const startEditing = () => {
    setEditingConfig({ ...config });
    setIsEditingConfig(true);
  };

  const cancelEditing = () => {
    setEditingConfig({ ...config });
    setIsEditingConfig(false);
  };

  return {
    config,
    configLoaded,
    editingConfig,
    setEditingConfig,
    isEditingConfig,
    configSaved,
    keychainWarning,
    dismissKeychainWarning: () => setKeychainWarning(null),
    keychainLocked,
    hasUnsavedSecrets,
    retryKeychain,
    startEditing,
    cancelEditing,
    saveConfig,
    showConfigPrompt,
    configPassword,
    setConfigPassword,
    configError,
    handleDecrypt,
    handleCancelPrompt,
    loadConfig,
  };
}
