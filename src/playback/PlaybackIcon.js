import React from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated from 'react-native-reanimated';
import { GlideIcon, glide } from '../components/glide.js';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, motion } from '../theme/tokens.js';

const glyphs = ['play', 'pause', 'rotate-ccw'];
// The same ones, filled, for the transport of Now Playing. Its pause is drawn: two bars with round ends.
const filledGlyphs = { play: 'play', 'rotate-ccw': 'refresh' };
const transition = {
  transitionProperty: ['opacity', 'transform'],
  transitionDuration: durations.press,
  transitionTimingFunction: motion.cssEaseOut,
};

export const PlaybackIcon = React.memo(function PlaybackIcon({ name, size, color, filled = false }) {
  const { reduceMotion } = useFolioTheme();
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}>
      {glyphs.map(glyph => {
        const selected = glyph === name;
        return (
          <Animated.View key={glyph} style={[styles.glyph, !reduceMotion && transition, {
            opacity: selected ? 1 : 0,
            transform: [{ scale: selected || reduceMotion ? 1 : 0.94 }],
          }]}>
            {filled && glyph === 'pause' ? <View style={[styles.bars, { gap: size * .16 }]}>
              {[0, 1].map(bar => <Animated.View key={bar} style={[{ width: size * .23, height: size * .74, borderRadius: size * .1, backgroundColor: color }, glide]} />)}
            </View> : filled ? <GlideIcon name={filledGlyphs[glyph]} size={size} color={color} style={glyph === 'play' ? styles.play : undefined} />
              : <Feather accessible={false} name={glyph} size={size} color={color} style={glyph === 'play' ? styles.play : undefined} />}
          </Animated.View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  glyph: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  play: { marginStart: 2 },
  bars: { flexDirection: 'row' },
});
