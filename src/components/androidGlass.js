import { Platform } from 'react-native';
import { requireNativeView, requireOptionalNativeModule } from 'expo';

// The glass of Android (modules/folio-glass). There is none on the other platforms, which have their own.
const glass = Platform.OS === 'android' ? requireOptionalNativeModule('FolioGlass') : null;

/**
 * What this phone can show through glass: 2, the page as through a lens (Android 13); 1, the page out of focus (Android 12);
 * 0, nothing, and glass is then a plain surface.
 */
export const glassLevel = glass?.level ?? 0;
/** What is behind the glass, a pane of it, and the page going out of sight at the edge of the screen. */
export const GlassStage = glassLevel ? requireNativeView('FolioGlass', 'FolioGlassStage') : null;
export const GlassPane = glassLevel ? requireNativeView('FolioGlass', 'FolioGlassView') : null;
export const GlassMist = glassLevel ? requireNativeView('FolioGlass', 'FolioMistView') : null;
