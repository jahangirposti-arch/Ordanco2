import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFolioTheme } from '../theme/appearance.js';
import { immersiveCoverHeight, immersiveStageHeight } from '../theme/layout.js';
import { curves, durations, elevation, motion } from '../theme/tokens.js';
import { coverSeed, coverTilt } from './coverMotion.js';
import { PlayerArtwork, useCoverCamera } from './PlayerArtwork.js';
import { LandingCover } from './PlayerSheet.js';
import { useReelPan } from './SongReel.js';

// Points per second from which letting go counts as a flick.
const flickVelocity = 700;
// The furthest a framed cover turns to the side it goes to, in degrees, how much smaller it gets, and how far from it the next one is.
const turnAside = 16;
const smallerAside = .14;
const apart = 1.08;
const appearing = FadeIn.duration(durations.emphasis).easing(curves.easeOut);
/** How much of its size a framed cover keeps while the music is paused. */
export const pausedCover = .88;

/** One framed cover of the reel: it turns and gets smaller as it leaves the front, like the sleeves of a shelf of records. */
function ReelSleeve({ song: { track, at, current }, place, size, camera, coverRef, playing, alive }) {
  const { color, reduceMotion } = useFolioTheme();
  const { clock, life } = camera;
  const seed = coverSeed(track.id);
  const passing = useAnimatedStyle(() => {
    const away = Math.max(-1, Math.min(1, at - place.get()));
    const far = Math.abs(away);
    if (far === 1) return { opacity: 0, transform: [{ translateX: away * size * apart }, { perspective: 1100 }, { rotateX: '0deg' }, { rotateY: '0deg' }, { scale: 1 }] };
    const { x, y } = coverTilt(clock.get(), seed, life.get());
    return {
      opacity: 1 - far * far * .5,
      transform: [{ translateX: away * size * apart }, { perspective: 1100 }, { rotateX: `${x}deg` }, { rotateY: `${y + turnAside * away}deg` }, { scale: 1 - smallerAside * far }],
    };
  });
  const breathing = {
    transform: [{ scale: playing || reduceMotion ? 1 : pausedCover }],
    transitionProperty: 'transform', transitionDuration: reduceMotion ? 0 : 320, transitionTimingFunction: motion.cssEaseOut,
  };
  return (
    <Animated.View pointerEvents={current ? 'auto' : 'none'} style={[ui.sleeve, passing]}>
      {/* The cover's shadow is in its own colour (the player's accent is drawn from it), so it glows rather than greys. */}
      <Animated.View style={[breathing, elevation(playing ? 2 : 1, { shadow: color.accent }), { borderRadius: 16, backgroundColor: color.wash }]}>
        <Animated.View entering={reduceMotion ? undefined : appearing}>
          <PlayerArtwork track={track} coverRef={current ? coverRef : undefined} size={size} camera={camera} playing={current && alive} living={current} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** The cover breathes back when paused, tilts slowly while it plays, and a finger takes it aside for the one next to it (SongReel). */
export function ArtworkStage({ audio, size, coverRef, reel, idle = false }) {
  const { reduceMotion, ambient, livingCovers } = useFolioTheme();
  const { status } = audio;
  const { songs, place } = reel;
  const alive = Boolean(status.playing) && !reduceMotion && ambient !== false && livingCovers !== false;
  const camera = useCoverCamera(alive);
  const gesture = useReelPan(reel, { reach: size * apart, distance: size * .28, flick: flickVelocity });
  return (
    <LandingCover idle={idle}>
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={{ width: size, height: size }}>
          {songs.map(song => <ReelSleeve key={song.key} song={song} place={place} size={size} camera={camera} coverRef={coverRef}
            playing={status.playing || status.isBuffering} alive={alive} />)}
        </View>
      </GestureDetector>
    </LandingCover>
  );
}

/**
 * Over an edge-to-edge cover the stage is the open space that shows it, down to where the title begins. It keeps
 * the cover's gestures: a swipe sideways changes the song, and takes the cover behind it and the title below along (SongReel).
 * It takes the room it is given, or with `scrolling` the height that shows the cover.
 */
export function ImmersiveStage({ reel, compact, scrolling = false }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const space = immersiveStageHeight(immersiveCoverHeight(width, height, insets.bottom), insets.top, compact);
  const gesture = useReelPan(reel, { reach: width, distance: width * .22, flick: flickVelocity });
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} accessible={false} style={[ui.immersive, scrolling ? { height: space } : ui.fill]} />
    </GestureDetector>
  );
}

const ui = StyleSheet.create({
  immersive: { width: '100%' },
  fill: { flex: 1 },
  sleeve: { position: 'absolute', top: 0, left: 0 },
});
