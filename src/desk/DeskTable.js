import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { artworkTone } from '../components/Artwork.js';
import { useFolioTheme } from '../theme/appearance.js';
import { deskTone } from '../theme/deskTone.js';
import { usePictureTone } from '../theme/pictureTone.js';

const noPicture = { urls: [], fallback: undefined };

/** The colour of the table under the pages: the theme's, with something of the cover that sounds. */
export function useDeskColour(track) {
  const { color, scheme, ambient, solidSurfaces } = useFolioTheme();
  const coloured = Boolean(track) && track.kind !== 'station' && ambient !== false && !solidSurfaces;
  const rgb = usePictureTone({ enabled: coloured, ...(coloured ? artworkTone(track) : noPicture) });
  return useMemo(() => deskTone(color, coloured ? rgb : null, scheme === 'light'), [color, coloured, rgb, scheme]);
}

/** What is behind everything in the window. It passes slowly from the colour of a song to that of the next one. */
export function DeskTable({ colour }) {
  const { reduceMotion } = useFolioTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colour }, !reduceMotion && ui.slow]} />;
}

const ui = StyleSheet.create({
  slow: /** @type {any} */ ({ transitionProperty: 'background-color', transitionDuration: '700ms', transitionTimingFunction: 'ease-out' }),
});
