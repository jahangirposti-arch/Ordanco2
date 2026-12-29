import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { openingLook } from './opening.js';

// In the app of Windows the window keeps its own colour (desktop/main), and in Expo Go the logo is not ours.
/** @type {{ remember?: (look: any) => void } | null} */
const native = Platform.OS === 'web' ? null : requireOptionalNativeModule('FolioOpening');

/** Leaves the screen with the logo ready for the next time the app opens, in the theme that is chosen now (modules/folio-opening). */
export function useOpening(ready, preference, nightTheme) {
  useEffect(() => {
    if (!ready || !native?.remember) return;
    const { name, colours } = openingLook(preference, nightTheme);
    try {
      // Android has a style for each theme; iOS takes the colours.
      native.remember(Platform.OS === 'ios' ? colours : name);
    } catch (error) {
      // Only how it opens is at stake: it will follow the light or dark of the phone.
      console.warn('The opening screen could not be changed.', error);
    }
  }, [nightTheme, preference, ready]);
}
