import { createContext } from 'react';

/**
 * Capsule search (sidebar hidden). Open, the top tabs fold into a menu button to leave it
 * room; PageToolbar owns the state, so the field and the tabs change in the same commit.
 */
export const SearchOpenContext = createContext<{
  isOpen: boolean;
  setIsOpened: (isOpened: boolean) => void;
  /** Closes the search, a search in it included: the menu button the tabs folded into. */
  closeSearch: () => void;
}>({
  isOpen: false,
  setIsOpened: () => {},
  closeSearch: () => {},
});
