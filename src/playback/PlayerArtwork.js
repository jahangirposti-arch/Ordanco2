import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import Animated, { Easing, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { Artwork, FullCover, aimedAt, artworkSource } from '../components/Artwork.js';
import { LivingCover } from '../components/LivingCover.js';
import { isVideoStill } from '../library/videoThumbnails.js';
import { useFolioTheme } from '../theme/appearance.js';
import { immersiveCoverHeight } from '../theme/layout.js';
import { alpha, blur, curves } from '../theme/tokens.js';
import { coverLayersReducer, firstLayer } from './coverLayers.js';
import { coverLight, coverPose, coverSeed, lap } from './coverMotion.js';
import { useCoverAim } from './useCoverAim.js';

export const coverRadius = 20;
// The camera's clock runs on for this many laps, hours of them, so it never has to start again and jump.
const laps = 1000;
const linear = Easing.linear;
// The cover of the next song dissolves over the previous one once its picture is in, or after this long without it.
const coverFade = 420;
const coverWait = 900;
// A new cover comes in close and out of focus, and settles into place as it sharpens.
const settling = 1100;
const closer = .12;
const focusBlur = (Platform.OS === 'ios' ? blur.ambientIOS : blur.ambientAndroid) / 3;
// While a finger drags the cover sideways it leans this far, at most, towards where it is taken.
const lean = 34;

/**
 * The camera over the cover (see coverMotion.js). While `alive` its `clock` runs and `life` wakes up to 1; when the music
 * stops the clock waits where it is and the cover eases back to how it was drawn. Both live on the UI thread.
 */
export function useCoverCamera(alive) {
  const clock = useSharedValue(0);
  const life = useSharedValue(0);
  useEffect(() => {
    if (!alive) {
      life.set(withTiming(0, { duration: 900, easing: curves.easeOut }));
      return undefined;
    }
    clock.set(withTiming(clock.get() + laps, { duration: laps * lap, easing: linear }));
    life.set(withTiming(1, { duration: 1800, easing: curves.easeInOut }));
    return () => cancelAnimation(clock);
  }, [alive, clock, life]);
  return useMemo(() => ({ clock, life }), [clock, life]);
}

/** A soft band of light that crosses the cover now and then, as over the sleeve of a record turned in the hand. */
function CoverLight({ camera: { clock, life }, width, height }) {
  const band = Math.round(width * .5);
  const crossing = useAnimatedStyle(() => {
    const across = coverLight(clock.get());
    if (across < 0) return { opacity: 0 };
    return {
      opacity: life.get() * Math.sin(Math.PI * across),
      transform: [{ translateX: interpolate(across, [0, 1], [-band * 1.6, width + band * .6]) }, { rotate: '18deg' }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[ui.light, { width: band, height: height * 1.5, top: -height * .25 }, crossing]}>
      <LinearGradient colors={['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, .2)', 'rgba(255, 255, 255, 0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/**
 * The cover of Now Playing. While the music plays it comes alive: a slow camera pushes in, wanders and turns over it,
 * along a path of its own for every song, and a soft light crosses it. Only transforms and an opacity run, on the UI
 * thread, over the image already loaded. Paused, with Reduce Motion, or with the ambient player turned off, it settles and
 * stands still (a video still keeps its closer crop). `camera` comes from useCoverCamera. On a computer a cover drawn by its
 * graphics card goes over it (LivingCover), and beats with the music while it is `playing`.
 */
export const PlayerArtwork = React.memo(function PlayerArtwork({ track, size, coverRef, camera, playing = false }) {
  const { styles } = useFolioTheme();
  const { clock, life } = camera;
  // A video still is cropped closer, and moves only sideways, so the bands of a letterboxed video stay outside.
  const still = isVideoStill(track.artworkUrl);
  const base = still ? 1.26 : 1;
  const seed = coverSeed(track.id);
  const motion = useAnimatedStyle(() => {
    const { x, y, rotate, zoom } = coverPose(clock.get(), seed, life.get(), size, size, still);
    return { transform: [{ translateX: x }, { translateY: y }, { rotate: `${rotate}deg` }, { scale: base * zoom }] };
  });
  return (
    <View style={styles.playerArtwork}>
      <View ref={coverRef} collapsable={false} style={[ui.frame, { width: size, height: size }]}>
        <Animated.View style={motion}>
          <Artwork track={track} size={size} radius={0} highResolution />
        </Animated.View>
        <CoverLight camera={camera} width={size} height={size} />
        <LivingCover track={track} size={size} playing={playing} zoom={base} />
      </View>
    </View>
  );
});

const veil = [0, 0, .12, .44, .94, 1];
const veilStops = /** @type {const} */ ([0, .48, .64, .78, .92, .97]);

/** The shade over an edge-to-edge cover, in the paper of the page (`tone`): clear over most of it and solid at its foot, in one smooth ease. */
export function CoverVeil({ tone, style }) {
  return <LinearGradient pointerEvents="none" colors={veil.map(value => alpha(tone, value))} locations={veilStops} style={style} />;
}

/** One cover of the stack, unseen until its picture has arrived (see coverLayers.js). One of the `whole` window is of the best quality there is, and alive as the framed one is there. */
function CoverLayer({ layer: { key, track, revealed }, width, height, change, camera: { clock, life }, swipe, whole, playing }) {
  const shown = useRef(revealed);
  const aim = useCoverAim(whole ? track : null, width, height);
  const opacity = useSharedValue(revealed ? 1 : 0);
  const settled = useSharedValue(revealed ? 1 : 0);
  // Only a cover that takes the place of another comes into focus: the first one is already there with the player.
  const [focus] = useState(() => (revealed ? null : artworkSource(track, 120)));
  const seed = coverSeed(track.id);
  const still = isVideoStill(track.artworkUrl);
  // A wide still already loses its sides in this tall frame: it is enlarged only enough to thin a letterbox band,
  // and the header's shade and the fade cover what is left of one.
  const base = still ? 1.1 : whole ? 1 : 1.02;
  const motion = useAnimatedStyle(() => {
    const { x, y, rotate, zoom } = coverPose(clock.get(), seed, life.get(), width, height, still);
    // It leans with the finger, and grows by as much as it leans, so no edge of it ever shows.
    const pull = Math.max(-lean, Math.min(lean, swipe.get() * .16));
    const grown = base * zoom * (1 + 2 * Math.abs(pull) / width) * (1 + closer * (1 - settled.get()));
    return { opacity: opacity.get(), transform: [{ translateX: x + pull * .8 }, { translateY: y }, { rotate: `${rotate}deg` }, { scale: grown }] };
  });
  const blurred = useAnimatedStyle(() => ({ opacity: interpolate(settled.get(), [0, .85], [1, 0], 'clamp') }));
  const reveal = useCallback(() => {
    if (shown.current) return;
    shown.current = true;
    change({ type: 'reveal', key });
    settled.set(withTiming(1, { duration: settling, easing: curves.easeOut }));
    opacity.set(withTiming(1, { duration: coverFade, easing: curves.easeOut }, finished => {
      if (finished) scheduleOnRN(change, { type: 'cover', key });
    }));
  }, [change, key, opacity, settled]);
  useEffect(() => {
    const late = setTimeout(reveal, coverWait);
    return () => clearTimeout(late);
  }, [reveal]);
  return (
    <Animated.View style={[ui.layer, { width, height }, motion]}>
      {whole ? aim === null ? null : <FullCover track={track} aim={aim} onLoad={reveal} /> : <Artwork track={track} size={width} height={height} radius={0} highResolution plain onLoad={reveal} />}
      {whole && aim !== null ? <LivingCover track={track} size={width} playing={playing} aim={aim} whole /> : null}
      {focus ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, blurred]}>
        <Image accessible={false} source={focus} contentFit="cover" contentPosition={aimedAt(aim ?? .5)} cachePolicy="memory-disk" blurRadius={focusBlur} style={StyleSheet.absoluteFill} />
      </Animated.View> : null}
    </Animated.View>
  );
}

/**
 * The cover edge to edge at the top of Now Playing, as on the iPhone lock screen: sharp, alive with the same slow
 * camera and light, under the status bar and the header. It draws in the background layer; the player's shade dissolves its foot
 * where the title begins, and the page lays its controls over it. The next song's cover comes into focus over this one, and
 * `swipe` (points the finger has dragged, a shared value) makes it lean towards where it is taken. In a computer it is `whole`, as tall
 * as the window (WholeCover), and there its graphics card is the one that moves it.
 * @param {{ track: any, playing: boolean, swipe: any, height?: number, whole?: boolean }} props
 */
export function ImmersiveCover({ track, playing, swipe, height: given = 0, whole = false }) {
  const { reduceMotion, livingCovers } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const bottom = useSafeAreaInsets().bottom;
  const coverHeight = given || immersiveCoverHeight(width, height, bottom);
  const camera = useCoverCamera(playing && !whole && !reduceMotion && livingCovers !== false);
  const [layers, change] = useReducer(coverLayersReducer, track, firstLayer);
  if (layers.at(-1).track !== track) change({ type: 'track', track });
  return (
    <View pointerEvents="none" style={[ui.immersive, { height: coverHeight }]}>
      {layers.map(layer => <CoverLayer key={layer.key} layer={layer} width={width} height={coverHeight} change={change} camera={camera} swipe={swipe} whole={whole} playing={playing} />)}
      {whole ? null : <>
        <CoverLight camera={camera} width={width} height={coverHeight} />
        {/* The header stays legible over the top of the cover. */}
        <LinearGradient colors={['rgba(0, 0, 0, .5)', 'rgba(0, 0, 0, 0)']} style={[ui.top, { height: Math.round(coverHeight * .3) }]} />
      </>}
    </View>
  );
}

const ui = StyleSheet.create({
  immersive: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  layer: { position: 'absolute', top: 0, left: 0 },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  light: { position: 'absolute', left: 0 },
  frame: { borderRadius: coverRadius, borderCurve: 'continuous', overflow: 'hidden' },
});
