import React, { useMemo } from 'react';
import { FolioTheme, useFolioTheme } from './context.js';
import { themedStyles } from './styles.js';
import { palettes } from './tokens.js';

/** The theme with the dark palette, for surfaces that are dark in every theme (the player over its cover, heroes). */
export function useDarkTheme(when = true) {
  const theme = useFolioTheme();
  const dark = when && theme.scheme === 'light';
  return useMemo(() => dark ? { ...theme, scheme: 'dark', color: palettes.dark, styles: themedStyles.dark } : theme, [dark, theme]);
}

/** Draws its children, and the glass among them, as on a dark surface. */
export function OnDark({ children }) {
  return <FolioTheme.Provider value={useDarkTheme()}>{children}</FolioTheme.Provider>;
}
