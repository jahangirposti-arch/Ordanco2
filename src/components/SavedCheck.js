import React from 'react';
import Animated from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, motion } from '../theme/tokens.js';
import { GlideIcon } from './glide.js';

const settling = { transitionProperty: 'transform', transitionDuration: durations.press, transitionTimingFunction: motion.cssEaseOut };

/**
 * Whether something is in the library: a filled check, or a plus that puts it there. In lists and in the mini player,
 * where it is first of all a state; in Now Playing, where it is an action, the favourite is a heart.
 */
export function SavedCheck({ saved, size = 24, tint }) {
  const { color, reduceMotion } = useFolioTheme();
  return (
    <Animated.View accessible={false} pointerEvents="none" style={[{ transform: [{ scale: saved || reduceMotion ? 1 : .92 }] }, !reduceMotion && settling]}>
      <GlideIcon name={saved ? 'checkmark-circle' : 'add-circle-outline'} size={size} color={saved ? color.accent : tint ?? color.soft} />
    </Animated.View>
  );
}
