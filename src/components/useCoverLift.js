import { useRef } from 'react';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import { useFolioTheme } from '../theme/appearance.js';
import { liftCover } from './coverLift.js';

/**
 * What a tile, a card or a row needs for the page it opens to come out of its cover (coverLift): `view` is for the box of the
 * cover, and `press` notes where it is and opens the page. With Reduce Motion it only opens it.
 * @param {{ cover: import('react').ReactNode, radius: number, square?: boolean, onPress: (() => void) | undefined }} props
 */
export function useCoverLift({ cover, radius, square = true, onPress }) {
  const { reduceMotion } = useFolioTheme();
  const screen = useSafeAreaFrame();
  const view = useRef(/** @type {any} */ (null));
  return { view, press: onPress && !reduceMotion ? () => liftCover(view.current, cover, radius, screen, onPress, square) : onPress };
}
