import { createContext, use } from 'react';

/** The resolved theme: colours, styles and the accessibility settings that change rendering. */
export const FolioTheme = createContext(null);

/** Where a page tells the app its own theme, or null when it no longer has one, for the dock that floats over it. */
export const PageThemeContext = createContext(/** @type {((theme: any) => void) | null} */ (null));

export function useFolioTheme() {
  return use(FolioTheme);
}
