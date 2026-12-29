import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PictureShade } from '../components/PictureShade.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, motion } from '../theme/tokens.js';
import { ImmersiveCover } from './PlayerArtwork.js';
import { LandingCover } from './PlayerSheet.js';

// It makes room for what opens beside the song in the time its column takes to move (DeskPlayer).
const moving = 420;
// How much of the window the picture takes to dissolve, and how far past the start of what is beside it that ends.
const dissolving = .26;
const past = .05;
// The mask is three windows wide: the picture whole, then its dissolving side, then nothing. Moving it is what dissolves the picture.
const solid = 1.2;
const steps = [[0, 1], [.2, .88], [.5, .5], [.8, .12], [1, 0]];
const mask = `linear-gradient(to right, ${steps.map(([at, seen]) => `rgba(0, 0, 0, ${seen}) ${((solid + dissolving * at) / 3 * 100).toFixed(2)}%`).join(', ')})`;
// The shade under the controls, from over the title to the foot of the window.
const veil = [0, .3, .66, .86, .95];
const veilStops = /** @type {const} */ ([0, .24, .4, .64, 1]);
const veilOver = 170;

/**
 * The cover of Now Playing in the window of a computer, from edge to edge of it and at the best quality there is, as the phone has it
 * over its controls: these lie on its foot, which darkens in the paper of the page. With something `beside` the song (where that starts, in points)
 * the picture goes with the column of the song (`shift`) and dissolves on that side into the blurred colours behind.
 * @param {{ track: any, playing: boolean, swipe: any, controls: number, beside: number | null, shift: number }} props
 */
export function WholeCover({ track, playing, swipe, controls, beside, shift }) {
  const { color, reduceMotion } = useFolioTheme();
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const duration = `${reduceMotion ? 0 : moving}ms`;
  const from = beside === null ? 0 : (solid + dissolving - past) * width - beside;
  const masked = /** @type {any} */ ({ maskImage: mask, maskRepeat: 'no-repeat', maskSize: '300% 100%', maskPosition: `${-Math.round(from)}px 0px`,
    transitionProperty: 'mask-position', transitionDuration: duration, transitionTimingFunction: motion.cssEaseOut });
  const moved = /** @type {any} */ ({ transform: [{ translateX: Math.round(shift) }], transitionProperty: 'transform', transitionDuration: duration, transitionTimingFunction: motion.cssEaseOut });
  return (
    <View testID="whole-cover" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, ui.clip, masked]}>
        <View style={[StyleSheet.absoluteFill, moved]}>
          <LandingCover style={StyleSheet.absoluteFill}>
            <ImmersiveCover track={track} playing={playing} swipe={swipe} height={height} whole />
          </LandingCover>
        </View>
      </View>
      <LinearGradient colors={veil.map(value => alpha(color.paper, value))} locations={veilStops} style={[ui.foot, { height: Math.min(height, controls + veilOver) }]} />
      <PictureShade top={top} />
    </View>
  );
}

const ui = StyleSheet.create({
  clip: { overflow: 'hidden' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
