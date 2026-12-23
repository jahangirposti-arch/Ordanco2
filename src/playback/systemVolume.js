import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

const moduleName = 'FolioAudioRoute';
const isMobile = Platform.OS === 'android' || Platform.OS === 'ios';
/** @type {{ supportsSystemVolume?: boolean, getVolume?: () => number } | null} */
const native = isMobile ? requireOptionalNativeModule(moduleName) : null;

/**
 * Whether the volume bar can move the phone's own volume: in the compiled app. In Expo Go, where its native module is not,
 * the bar moves a level of the app's own, over the one of the phone.
 */
export const movesSystemVolume = native?.supportsSystemVolume === true;

/**
 * Unseen, it goes with the bar: while it is on screen the phone's buttons move the music without the notice of the system,
 * and `onVolume` tells of every change. Its ref has `setVolume(level)`, which gives where the volume ends, or null if it cannot be moved.
 */
export const SystemVolumeView = movesSystemVolume ? requireNativeView(moduleName, 'FolioVolumeView') : null;

/** The phone's volume now, from 0 to 1. */
export function systemVolume() {
  try {
    const level = native?.getVolume?.();
    return typeof level === 'number' && Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 1;
  } catch {
    return 1;
  }
}
