import { createContext, use } from 'react';

/**
 * The resolved theme: colours, styles and the accessibility settings that change rendering. `scheme` is that of the surface
 * being drawn, and `appScheme` that of the app, which stays light under a page that is dark in every theme.
 */
export const FolioTheme = createContext(null);

/** Where a page tells the app its own theme, or null when it no longer has one, for the dock that floats over it. */
export const PageThemeContext = createContext(/** @type {((theme: any) => void) | null} */ (null));

export function useFolioTheme() {
  return use(FolioTheme);
}
