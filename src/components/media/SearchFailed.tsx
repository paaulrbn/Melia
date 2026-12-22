import { RefreshCw } from 'lucide-react';
import { Button } from '../ui';
import { EMPTY_STATE } from './mediaListClasses';

/** Takes the place of the results when the server did not answer. */
export function SearchFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className={EMPTY_STATE} role="alert">
      <p>Recherche impossible</p>
      <Button variant="secondary" leftIcon={<RefreshCw size={16} />} onClick={onRetry}>
        Réessayer
      </Button>
    </div>
  );
}
