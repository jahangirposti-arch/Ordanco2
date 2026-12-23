import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useLasting } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, durations, motion } from '../theme/tokens.js';

// Most songs start sooner than this, and a ring that only flashes says nothing.
const noticeable = 280;
// From here on the wait is worth words too.
const slowly = 9000;

const turning = {
  animationName: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } },
  animationDuration: 900, animationIterationCount: 'infinite', animationTimingFunction: 'linear',
};
// Without movement, the whole ring lights up and dims.
const breathing = {
  animationName: { from: { opacity: .3 }, to: { opacity: 1 } },
  animationDuration: 1100, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out',
};
const appearing = { transitionProperty: 'opacity', transitionDuration: durations.base, transitionTimingFunction: motion.cssEaseOut };

/**
 * The wait for a song, round the button that plays it: it is seen where one is already looking, and it moves nothing. It
 * goes inside the button, in the middle of it, `size` wide. The button itself says that it is busy to a screen reader.
 */
export function LoadingRing({ active, size, width = 2.5, tint }) {
  const { color, reduceMotion } = useFolioTheme();
  const shown = useLasting(active, noticeable);
  const ink = tint ?? color.accent;
  const line = { width: size, height: size, borderRadius: size / 2, borderWidth: width };
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, ui.center, appearing, { opacity: shown ? 1 : 0 }]}>
      {shown ? <>
        <View style={[ui.line, line, { borderColor: alpha(ink, .22) }]} />
        <Animated.View style={[ui.line, line, reduceMotion ? [{ borderColor: ink }, breathing]
          : [{ borderColor: 'transparent', borderTopColor: ink, borderRightColor: ink }, turning]]} />
      </> : null}
    </Animated.View>
  );
}

/** What the player has to say, which is only what is wrong; a wait has its ring, and words when it is a long one. */
export function usePlaybackNotice(audio) {
  const slow = useLasting(audio.status.isBuffering, slowly);
  return audio.playbackNotice || (slow ? 'Está tardando en cargar. Puede ser la conexión.' : '');
}

const ui = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute' },
});
