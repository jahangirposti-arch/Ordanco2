import { requireOptionalNativeModule } from 'expo';
import { PixelRatio, Platform } from 'react-native';

/**
 * The Dynamic Island is iOS's work: it leaves it empty while the app is on screen and makes the window fly into it on the
 * way out, once it knows whose the music is (NowPlayingBoard, in patches/expo-audio). This is the way back for an iPhone
 * where the song stays in the island over the open app all the same: the app then keeps the song from iOS while it is open.
 * @type {{ setIslandEmptyWhileOpen?: (isEmpty: boolean) => void } | null}
 */
const native = Platform.OS === 'ios' && !Platform.isPad ? requireOptionalNativeModule('FolioNowPlaying') : null;

/**
 * Whether an iPhone has an island. It takes 59 points or more of the screen, 177 pixels, and the tallest notch 150. In pixels,
 * because Display Zoom changes the points.
 * @param {{ top: number, right: number, left: number }} insets
 */
export function hasIsland({ top, right, left }, scale = PixelRatio.get()) {
  return typeof native?.setIslandEmptyWhileOpen === 'function' && Math.max(top, right, left) * scale >= 160;
}

/** @param {boolean} isEmpty */
export function emptyIslandWhileOpen(isEmpty) {
  native?.setIslandEmptyWhileOpen?.(isEmpty);
}
