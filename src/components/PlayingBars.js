import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';

// Each bar has a pace of its own, so that the four never move as one. The height is the one it keeps when it is still.
const bars = [{ rest: .45, low: .25, pace: 620 }, { rest: .85, low: .4, pace: 480 }, { rest: .6, low: .2, pace: 720 }, { rest: 1, low: .35, pace: 540 }];
const dancing = bars.map(({ low, pace }) => ({
  animationName: { from: { transform: [{ scaleY: low }] }, to: { transform: [{ scaleY: 1 }] } },
  animationDuration: pace, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out',
}));

/** Four bars that dance while the song sounds, and stand still on pause: which one it is, in a list. */
export function PlayingBars({ playing, size = 14, tint }) {
  const { color, reduceMotion } = useFolioTheme();
  const width = Math.max(2, Math.round(size * .16));
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[ui.bars, { height: size, gap: Math.max(1, width * .6) }]}>
      {bars.map(({ rest }, index) => (
        <Animated.View key={index} style={[ui.bar, { width, height: size, borderRadius: width / 2, backgroundColor: tint ?? color.accent },
          playing && !reduceMotion ? dancing[index] : { transform: [{ scaleY: rest }] }]} />
      ))}
    </View>
  );
}

const ui = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  bar: { transformOrigin: 'bottom' },
});
