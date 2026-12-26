import { useMemo } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLayoutMetrics } from './layout.js';

const isIPhone = Platform.OS === 'ios' && Platform.constants.interfaceIdiom === 'phone';
// The app only runs in a browser inside the window it has on Windows (desktop/).
const desk = Platform.OS === 'web';

/**
 * @param {number} [playerExtra] what the player's controls take besides the usual (getLayoutMetrics)
 * @param {boolean} [panel] whether the window of a computer is to show what sounds along its end
 */
export function useLayout(playerExtra = 0, panel = false) {
  const { width, height, fontScale } = useWindowDimensions();
  const { top, right, bottom, left } = useSafeAreaInsets();
  return useMemo(() => getLayoutMetrics({ width, height, fontScale, isIPhone, desk, panel }, { top, right, bottom, left }, playerExtra),
    [width, height, fontScale, top, right, bottom, left, playerExtra, panel]);
}

/**
 * A sideways shelf reaches the edges of the screen: it scrolls out under the page margin instead of being cut at it,
 * and its first and last items still line up with the text above.
 */
export function useShelfEdge() {
  const { gutter } = useLayout();
  return useMemo(() => ({ style: { marginHorizontal: -gutter }, content: { paddingHorizontal: gutter } }), [gutter]);
}
