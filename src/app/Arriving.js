import React, { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, spacing } from '../theme/tokens.js';

const budding = { duration: 460, dampingRatio: .74 };

/**
 * What comes to the dock, the mini player or the bar of the chosen songs, rises to its place, whatever shape that has. With
 * `out`, how far under its place the tabs are, it comes out of them like a drop: small, and a little past where it stays. It is
 * never translucent on the way, which glass cannot be.
 */
export function Arriving({ children, style, out = 0 }) {
  const { reduceMotion } = useFolioTheme();
  const left = useSharedValue(reduceMotion ? 0 : 1);
  useEffect(() => { left.set(out ? withSpring(0, budding) : withTiming(0, { duration: durations.base, easing: curves.easeOut })); }, [left, out]);
  const rise = useAnimatedStyle(() => {
    const still = left.get();
    if (!out) return { transform: [{ translateY: still * spacing.md }] };
    return { transform: [{ translateY: still * out }, { scaleX: 1 - still * .42 }, { scaleY: 1 - still * .24 }] };
  });
  return <Animated.View pointerEvents="box-none" style={[style, rise]}>{children}</Animated.View>;
}
