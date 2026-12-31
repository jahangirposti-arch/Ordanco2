import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, springs } from '../theme/tokens.js';
import { BrandArcs } from './BrandArcs.js';

const pressed = { duration: durations.press, easing: curves.easeOut };
const spreading = { duration: durations.grow, easing: curves.easeOut };

/**
 * The favourite of the song that sounds. As it is saved the heart beats once, and the two arcs of the logo go out of it as a wave;
 * as it is taken off it only shrinks for a moment. Give it the song as `key`, so that a new song that was already saved does not beat.
 */
export function BeatingFavorite({ saved, tint, size = 22 }) {
  const { color, reduceMotion } = useFolioTheme();
  const beat = useSharedValue(1);
  const wave = useSharedValue(1);
  const before = useRef(saved);
  useEffect(() => {
    if (before.current === saved) return;
    before.current = saved;
    if (reduceMotion) return;
    beat.set(withSequence(withTiming(saved ? 1.32 : .82, pressed), withSpring(1, springs.snap)));
    if (!saved) return;
    wave.set(0);
    wave.set(withTiming(1, spreading));
  }, [beat, reduceMotion, saved, wave]);
  const beating = useAnimatedStyle(() => ({ transform: [{ scale: beat.get() }] }));
  const spread = useAnimatedStyle(() => ({
    opacity: interpolate(wave.get(), [0, .12, 1], [0, 1, 0]),
    transform: [{ scale: interpolate(wave.get(), [0, 1], [.8, 2.3]) }, { rotate: `${interpolate(wave.get(), [0, 1], [-50, 30])}deg` }],
  }));
  return (
    <View accessible={false}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.wave, spread]}><BrandArcs size={size} tint={color.accent} /></Animated.View>
      <Animated.View style={beating}>
        <Ionicons name={saved ? 'heart' : 'heart-outline'} size={size} color={tint || (saved ? color.accent : color.soft)} />
      </Animated.View>
    </View>
  );
}

const ui = StyleSheet.create({
  wave: { alignItems: 'center', justifyContent: 'center' },
});
