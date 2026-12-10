import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { Button, IconButton } from '../ui';

interface StatusBannerProps {
  readonly title: string;
  readonly detail?: string | null;
  readonly onRetry?: () => void;
  readonly onDismiss?: () => void;
}

// "status-banner" stays as a hook: the detail pages reset the banner's bottom margin through it
const ROOT =
  'status-banner mb-4 flex items-center gap-3 rounded-[12px] border border-solid border-[rgba(229,9,20,0.3)] ' +
  'bg-[rgba(229,9,20,0.08)] px-4 py-3';

/** Inline error banner: unreachable server or failed action, with retry / dismiss. */
export function StatusBanner({ title, detail, onRetry, onDismiss }: Readonly<StatusBannerProps>) {
  return (
    <div className={ROOT} role="alert">
      <AlertTriangle size={18} className="shrink-0 text-danger" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-fg">{title}</span>
        {detail && (
          <span className="overflow-hidden text-xs text-ellipsis whitespace-nowrap text-fg-tertiary">{detail}</span>
        )}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" leftIcon={<RefreshCw size={14} />} onClick={onRetry}>
          Réessayer
        </Button>
      )}
      {onDismiss && (
        <IconButton
          icon={<X size={14} />}
          onClick={onDismiss}
          aria-label="Fermer le message"
          size="sm"
          variant="ghost"
        />
      )}
    </div>
  );
}
