import { useState, useEffect, useCallback } from 'react';
import { AppInfo, UpdateCheckResult } from '../types';
import { checkUpdate, getAppInfo, installUpdate } from '../services/system';

export function useUpdater() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [updateVersion, setUpdateVersion] = useState<string | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusText, setUpdateStatusText] = useState<string | null>(null);

  const loadAppInfo = useCallback(async () => {
    try {
      const info = await getAppInfo();
      setAppInfo(info);
      return info;
    } catch {
      // Failed to load app info from backend; return null
      return null;
    }
  }, []);

  useEffect(() => {
    void loadAppInfo();

    const updateTimer = setTimeout(async () => {
      try {
        const res: UpdateCheckResult = await checkUpdate();
        if (res.available && res.latest_version) {
          setUpdateVersion(res.latest_version);
        }
      } catch {
        // Automatic update check failed silently; ignore
      }
    }, 3000);

    return () => clearTimeout(updateTimer);
  }, [loadAppInfo]);

  const handleManualCheck = async () => {
    setCheckingUpdate(true);
    setUpdateStatusText(null);
    try {
      const res = await checkUpdate();
      if (res.available && res.latest_version) {
        setUpdateVersion(res.latest_version);
        setUpdateStatusText(`Mise à jour v${res.latest_version} disponible`);
      } else if (res.error) {
        setUpdateStatusText(`Erreur : ${res.error}`);
      } else {
        setUpdateStatusText(`Vous utilisez la dernière version (v${res.current_version})`);
      }
    } catch (e: unknown) {
      setUpdateStatusText(`Erreur : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstall = async () => {
    setIsInstalling(true);
    setInstallError(null);
    try {
      await installUpdate();
    } catch (e: unknown) {
      setInstallError(e instanceof Error ? e.message : String(e));
      setIsInstalling(false);
    }
  };

  const dismissUpdate = () => {
    setUpdateVersion(null);
    setInstallError(null);
  };

  return {
    appInfo,
    updateVersion,
    isInstalling,
    installError,
    checkingUpdate,
    updateStatusText,
    handleManualCheck,
    handleInstall,
    dismissUpdate,
    loadAppInfo,
  };
}
