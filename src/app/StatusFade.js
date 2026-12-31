import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { EdgeMist, useFolioTheme, useGlassTier } from '../theme/appearance.js';
import { alpha, durations } from '../theme/tokens.js';

// On iOS, bands of blur from the top edge down: where they overlap the blur adds up, so it is strongest under the clock and
// thins to nothing below it, a progressive blur without a mask.
const statusBands = [1, .74, .5, .28];

/**
 * Keeps the clock and battery legible over content that scrolls beneath the status bar. At rest nothing is drawn, so the screen
 * reaches the top edge; it appears once content passes under the bar. iOS stacks its materials, with no colour laid over them; on
 * Android the page goes out of focus little by little, and into its own colour (EdgeMist). Older Android, and Reduce Transparency,
 * keep a light fade of the page colour. It goes in the GlassTargetContext of the page.
 */
export function StatusFade({ edge, height, top }) {
  const { color, reduceMotion } = useFolioTheme();
  const tier = useGlassTier();
  const shown = useAnimatedStyle(() => ({ opacity: reduceMotion ? edge.get() : withTiming(edge.get(), { duration: durations.base }) }));
  return (
    <Animated.View pointerEvents="none" style={[ui.fade, { height }, shown]}>
      {tier === 'lens' ? <EdgeMist />
        : Platform.OS === 'ios' && tier !== 'solid' ? statusBands.map(share => <BlurView key={share} intensity={9} tint="default" style={[ui.band, { height: height * share }]} />)
          : <LinearGradient colors={[alpha(color.paper, .94), alpha(color.paper, .82), alpha(color.paper, 0)]} locations={[0, top / height, 1]} style={StyleSheet.absoluteFill} />}
    </Animated.View>
  );
}

const ui = StyleSheet.create({
  fade: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 },
  band: { position: 'absolute', top: 0, left: 0, right: 0 },
});
