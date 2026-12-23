import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFolioTheme } from '../theme/context.js';
import { touch } from '../theme/tokens.js';

/**
 * The shade over the top of a picture, behind the clock and the buttons: `top` is the height of the status bar. A dark
 * picture hardly needs it; over a white cover it is deep enough for light type to be read.
 */
export function PictureShade({ top }) {
  const { pictureLight = .5 } = useFolioTheme();
  const depth = .44 + .28 * pictureLight;
  return (
    <LinearGradient pointerEvents="none" colors={[depth, depth * .82, 0].map(value => `rgba(0, 0, 0, ${value.toFixed(3)})`)} locations={[0, .5, 1]}
      style={[ui.shade, { height: top + touch.min * 2.2 }]} />
  );
}

const ui = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
});
