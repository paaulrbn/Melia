import { useEffect, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { IS_WINDOWS } from '../../hooks/useSidebar';
import { CAPTION_BUTTONS, CAPTION_BUTTON_CLOSE, CAPTION_BUTTON_NEUTRAL } from './layoutClasses';

// Segoe Fluent Icons: the glyphs of the native Windows caption buttons
const GLYPHS = { minimize: '\uE921', maximize: '\uE922', restore: '\uE923', close: '\uE8BB' };

const HAS_CAPTION_BUTTONS = IS_WINDOWS && isTauri();

export function WindowControls() {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!HAS_CAPTION_BUTTONS) return;
    const appWindow = getCurrentWindow();
    const sync = () => void appWindow.isMaximized().then(setIsMaximized);
    sync();
    const unlisten = appWindow.onResized(sync);
    return () => void unlisten.then(stop => stop());
  }, []);

  if (!HAS_CAPTION_BUTTONS) return null;

  const maximizeLabel = isMaximized ? 'Restaurer' : 'Agrandir';

  return (
    <div className={CAPTION_BUTTONS}>
      <button
        type="button"
        className={CAPTION_BUTTON_NEUTRAL}
        aria-label="Réduire"
        title="Réduire"
        onClick={() => void getCurrentWindow().minimize()}
      >
        <span aria-hidden="true">{GLYPHS.minimize}</span>
      </button>
      <button
        type="button"
        className={CAPTION_BUTTON_NEUTRAL}
        aria-label={maximizeLabel}
        title={maximizeLabel}
        onClick={() => void getCurrentWindow().toggleMaximize()}
      >
        <span aria-hidden="true">{isMaximized ? GLYPHS.restore : GLYPHS.maximize}</span>
      </button>
      <button
        type="button"
        className={CAPTION_BUTTON_CLOSE}
        aria-label="Fermer"
        title="Fermer"
        onClick={() => void getCurrentWindow().close()}
      >
        <span aria-hidden="true">{GLYPHS.close}</span>
      </button>
    </div>
  );
}
