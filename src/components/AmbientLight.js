import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, fallbackCover } from '../theme/tokens.js';
import { artworkSource } from './Artwork.js';

/**
 * Ondarco's signature: the cover of what is playing, blurred into light at the top of the screen, as if the
 * record lit the studio. Home, Search, Library and Profile share it, so the whole app takes the colour of
 * the music, and a song without a picture lights it with its generated cover. It steps aside for Reduce Transparency, Increase Contrast and the "fondo según la portada"
 * setting, and cross-fades when the song changes (instantly with Reduce Motion).
 *
 * `fixed` pins the light behind a scrolling screen; otherwise it scrolls away with the content above it.
 */
export function AmbientLight({ track, fixed = false, height = 620 }) {
  const { color, scheme, solidSurfaces, highContrast, reduceMotion, ambient } = useFolioTheme();
  if (!track || track.kind === 'station' || solidSurfaces || highContrast || ambient === false) return null;
  const source = artworkSource(track, 120);
  const generated = fallbackCover(track).edge;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[fixed ? ui.fixed : ui.scrolling, { height }]}>
      {source ? <Image accessible={false} source={source} contentFit="cover" cachePolicy="memory"
        blurRadius={Platform.OS === 'ios' ? 90 : 28} transition={reduceMotion ? 0 : 500} style={ui.image} />
        : <Animated.View key={generated} entering={reduceMotion ? undefined : FadeIn.duration(500)} style={StyleSheet.absoluteFill}>
          <View style={[ui.image, { backgroundColor: generated }]} />
        </Animated.View>}
      {/* Over cream a dark cover would read as dirt, not light: by day the paper shows more. */}
      <LinearGradient colors={[alpha(color.paper, scheme === 'light' ? .72 : fixed ? .5 : .35), alpha(color.paper, .84), color.paper]} locations={[0, .55, 1]}
        style={StyleSheet.absoluteFill} />
    </View>
  );
}

const ui = StyleSheet.create({
  scrolling: { position: 'absolute', top: -160, left: -48, right: -48, overflow: 'hidden' },
  fixed: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  image: { ...StyleSheet.absoluteFill, opacity: .75, transform: [{ scale: 1.3 }] },
});
