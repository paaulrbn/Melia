import { createContext } from 'react';

/**
 * Whether the capsule search is open (sidebar hidden): the top tabs fold into a menu button
 * to leave it room. Written by the search, read by the tabs.
 */
export const SearchOpenContext = createContext<{ isOpen: boolean; setIsOpen: (isOpen: boolean) => void }>({
  isOpen: false,
  setIsOpen: () => {},
});
