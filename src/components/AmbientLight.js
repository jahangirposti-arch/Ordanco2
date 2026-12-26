import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { pictureSource } from './Artwork.js';

/**
 * Ondarco's signature: the cover of what is playing, blurred into light at the top of the screen, as if the
 * record lit the studio. Home, Search, Library and Profile share it, so the whole app takes the colour of
 * the music, and a song without a picture lights it with its drawn cover. It steps aside for Reduce Transparency, Increase Contrast and the "fondo según la portada"
 * setting, and cross-fades when the song changes (instantly with Reduce Motion).
 *
 * `fixed` pins the light behind a scrolling screen; otherwise it scrolls away with the content above it.
 */
export function AmbientLight({ track, fixed = false, height = 620 }) {
  const { color, scheme, solidSurfaces, highContrast, reduceMotion, ambient } = useFolioTheme();
  if (!track || track.kind === 'station' || solidSurfaces || highContrast || ambient === false) return null;
  const source = pictureSource(track, 120);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[fixed ? ui.fixed : ui.scrolling, !fixed && Platform.OS === 'web' && ui.ends, { height }]}>
      <Image accessible={false} source={source} contentFit="cover" cachePolicy="memory"
        blurRadius={Platform.OS === 'ios' ? 90 : 28} transition={reduceMotion ? 0 : 500} style={ui.image} />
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
  // It ends before the bar that scrolls the page of a computer, and not against it; and it is under the page, wherever it is put.
  ends: /** @type {any} */ ({ zIndex: -1, maskImage: 'linear-gradient(to right, #000 calc(100% - 200px), transparent calc(100% - 64px))' }),
});
