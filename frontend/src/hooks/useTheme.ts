import { useSyncExternalStore } from 'react';

import { getTheme, setTheme, subscribeToTheme } from '../lib/theme';

/**
 * The current theme and a setter. useSyncExternalStore reads the theme from <html> (its one home)
 * instead of copying it into React state, so every component using this hook re-renders together
 * when it changes, without a context provider.
 */
export function useTheme() {
  const theme = useSyncExternalStore(subscribeToTheme, getTheme);
  return { theme, setTheme };
}
