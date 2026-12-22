import { X } from 'lucide-react';
import { IconButton } from '../ui';

// Centred on the content, not the window. The centring is a transform (not `translate`) so the
// rise keyframes, which animate the transform, keep it.
const ISLAND =
  'fixed bottom-5 left-[calc(50%_+_var(--sidebar-docked-width,0px)_/_2)] z-200 flex items-center gap-2 ' +
  'rounded-pill border border-solid border-[rgba(255,255,255,0.08)] bg-[#181818] py-2 pr-2 pl-4 whitespace-nowrap ' +
  '[box-shadow:0_8px_24px_rgba(0,0,0,0.5)] [transform:translateX(-50%)] ' +
  'animate-[islandRise_0.35s_cubic-bezier(0.32,0.72,0,1)_both]';

const CTA =
  'rounded-pill [border:none] bg-[rgba(255,255,255,0.9)] px-4 py-1.5 font-body text-2xs font-semibold text-[#0a0a0a] ' +
  'transition-[opacity] duration-(--duration-fast) ease-out enabled:hover:opacity-85 disabled:opacity-40';

const DISMISS =
  '[border:none] bg-transparent text-icon-disabled transition-[color] duration-(--duration-fast) ease-out ' +
  'enabled:hover:duration-(--duration-micro)';

interface UpdateBannerProps {
  readonly updateVersion: string | null;
  readonly isInstalling: boolean;
  /** Why the last installation failed. */
  readonly error: string | null;
  readonly onInstall: () => void;
  readonly onDismiss: () => void;
}

export function UpdateBanner({
  updateVersion,
  isInstalling,
  error,
  onInstall,
  onDismiss,
}: Readonly<UpdateBannerProps>) {
  if (!updateVersion) return null;

  let label = 'Installer';
  if (isInstalling) label = 'Installation…';
  else if (error) label = 'Réessayer';

  return (
    <div className={ISLAND}>
      <span className="size-1.5 shrink-0 rounded-[50%] bg-accent" />
      {error ? (
        <span className="font-body text-xs font-normal text-danger" role="alert" title={error}>
          L’installation a échoué
        </span>
      ) : (
        <span className="font-body text-xs font-normal text-fg-secondary">v{updateVersion} disponible</span>
      )}
      <button className={CTA} onClick={onInstall} disabled={isInstalling}>
        {label}
      </button>
      <IconButton
        icon={<X size={12} />}
        onClick={onDismiss}
        aria-label="Ignorer la mise à jour"
        size="sm"
        shape="circle"
        variant="ghost"
        className={DISMISS}
      />
    </div>
  );
}
