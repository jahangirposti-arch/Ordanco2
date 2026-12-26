import React, { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, spacing } from '../theme/tokens.js';

/** What comes to the dock, the mini player or the bar of the chosen songs, rises to its place, whatever shape that has. */
export function Arriving({ children, style }) {
  const { reduceMotion } = useFolioTheme();
  const below = useSharedValue(reduceMotion ? 0 : spacing.md);
  useEffect(() => { below.set(withTiming(0, { duration: durations.base, easing: curves.easeOut })); }, [below]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: below.get() }] }));
  return <Animated.View pointerEvents="box-none" style={[style, rise]}>{children}</Animated.View>;
}
