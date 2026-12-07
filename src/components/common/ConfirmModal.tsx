import React from 'react';
import { Modal } from './Modal';
import { MODAL_BACKDROP, MODAL_SHEET } from './modalClasses';
import { Button } from '../ui';
import { AlertTriangle, Trash2 } from 'lucide-react';

// Above the other sheets, and it appears at once (no fade or slide)
const BACKDROP = `${MODAL_BACKDROP} z-200`;
const CONTENT = `${MODAL_SHEET} max-w-110 p-6 [box-shadow:var(--sheet-shadow),inset_0_1px_0_rgb(255_255_255/0.06)]`;

const ICON_COLORS = { danger: 'text-danger', primary: 'text-fg' } as const;

export interface ConfirmModalProps {
  readonly isOpen: boolean;
  readonly title: string;
  readonly message: React.ReactNode;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly variant?: 'danger' | 'primary';
  readonly icon?: React.ReactNode;
  readonly isLoading?: boolean;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  variant = 'danger',
  icon,
  isLoading = false,
  onConfirm,
  onClose,
}: Readonly<ConfirmModalProps>) {
  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      backdropClassName={BACKDROP}
      contentClassName={CONTENT}
      showCloseButton={false}
    >
      <div className="flex items-start gap-4">
        <div className={`flex shrink-0 items-center justify-center pt-0.5 ${ICON_COLORS[variant]}`}>
          {icon || (variant === 'danger' ? <Trash2 size={20} /> : <AlertTriangle size={20} />)}
        </div>
        <div className="flex-1">
          <h3 className="mx-0 mt-0 mb-2 font-heading text-md font-semibold tracking-[-0.2px] text-fg">{title}</h3>
          <div className="text-sm leading-[1.5] text-fg-secondary [&_strong]:font-semibold [&_strong]:text-fg">
            {message}
          </div>
        </div>
      </div>
      <div className="mt-6 flex items-center gap-3 *:flex-1">
        <Button variant="secondary" size="md" fullWidth onClick={onClose} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button
          variant={variant}
          size="md"
          fullWidth
          isLoading={isLoading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
