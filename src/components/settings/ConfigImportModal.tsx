import { Modal } from '../common/Modal';
import { MODAL_SHEET_ANIMATED } from '../common/modalClasses';
import { Button, Input } from '../ui';

interface ConfigImportModalProps {
  readonly isOpen: boolean;
  readonly password: string;
  readonly onPasswordChange: (pwd: string) => void;
  readonly error: string | null;
  readonly onDecrypt: () => void;
  readonly onClose: () => void;
}

export function ConfigImportModal({
  isOpen,
  password,
  onPasswordChange,
  error,
  onDecrypt,
  onClose,
}: Readonly<ConfigImportModalProps>) {
  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      contentClassName={`${MODAL_SHEET_ANIMATED} m-auto mt-[100px] max-w-100 p-[30px]`}
      showCloseButton={false}
    >
      <h2>Import de configuration</h2>
      <p className="mb-5 text-fg-secondary">
        Veuillez entrer le mot de passe pour charger votre configuration Melia.
      </p>

      <div className="mb-5">
        <Input
          type="password"
          inputSize="md"
          fullWidth
          value={password}
          onChange={e => onPasswordChange(e.target.value)}
          placeholder="Mot de passe"
          error={error || undefined}
          onKeyDown={e => {
            if (e.key === 'Enter') onDecrypt();
          }}
          autoFocus
        />
      </div>

      <div className="flex justify-end gap-3">
        <Button variant="ghost" size="sm" onClick={onClose}>
          Annuler
        </Button>
        <Button variant="primary" size="sm" onClick={onDecrypt}>
          Charger
        </Button>
      </div>
    </Modal>
  );
}
