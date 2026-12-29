import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { impact } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { immersiveCoverHeight, immersiveStageHeight } from '../theme/layout.js';
import { elevation, motion, springs } from '../theme/tokens.js';
import { coverSeed, coverTilt } from './coverMotion.js';
import { PlayerArtwork, useCoverCamera } from './PlayerArtwork.js';
import { LandingCover } from './PlayerSheet.js';
import { swipeTurn } from './swipeTurn.js';

// Points per second from which letting go counts as a flick.
const flickVelocity = 700;
// The furthest the framed cover turns to the side it is dragged to, in degrees.
const turnWithFinger = 14;
/** How much of its size a framed cover keeps while the music is paused. */
export const pausedCover = .88;

/** The cover breathes back when paused, tilts slowly while it plays and can be flicked sideways to change recording. */
export function ArtworkStage({ audio, size, coverRef, entering, markSwipe, idle = false }) {
  const { color, reduceMotion, ambient, livingCovers } = useFolioTheme();
  const { track, status, canNext, skip } = audio;
  const alive = Boolean(status.playing) && !reduceMotion && ambient !== false && livingCovers !== false;
  const camera = useCoverCamera(alive);
  const { clock, life } = camera;
  const seed = coverSeed(track.id);
  const offset = useSharedValue(0);
  const playing = status.playing || status.isBuffering;
  const gesture = useMemo(() => {
    const go = delta => {
      markSwipe(delta);
      impact();
      skip(delta);
    };
    return Gesture.Pan().activeOffsetX([-16, 16]).failOffsetY([-18, 18])
      .onUpdate(event => {
        const blocked = event.translationX < 0 && !canNext;
        offset.set(reduceMotion ? 0 : event.translationX * (blocked ? .15 : .6));
      })
      .onEnd(event => {
        const turn = swipeTurn(event.translationX, event.velocityX, size * .28, flickVelocity);
        if (turn < 0 || (turn > 0 && canNext)) scheduleOnRN(go, turn);
      })
      .onFinalize(event => { offset.set(withSpring(0, { ...springs.snap, velocity: event.velocityX * .3 })); });
  }, [canNext, markSwipe, offset, reduceMotion, size, skip]);
  const drag = useAnimatedStyle(() => {
    const { x, y } = coverTilt(clock.get(), seed, life.get());
    const turn = turnWithFinger * Math.max(-1, Math.min(1, offset.get() / size));
    return { transform: [{ translateX: offset.get() }, { perspective: 1100 }, { rotateX: `${x}deg` }, { rotateY: `${y + turn}deg` }] };
  });
  const breathing = {
    transform: [{ scale: playing || reduceMotion ? 1 : pausedCover }],
    transitionProperty: 'transform', transitionDuration: reduceMotion ? 0 : 320, transitionTimingFunction: motion.cssEaseOut,
  };
  return (
    <LandingCover idle={idle}>
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} style={drag}>
          {/* The cover's shadow is in its own colour (the player's accent is drawn from it), so it glows rather than greys. */}
          <Animated.View style={[breathing, elevation(playing ? 2 : 1, { shadow: color.accent }), { borderRadius: 16, backgroundColor: color.wash }]}>
            <Animated.View key={track.id} entering={entering}>
              <PlayerArtwork track={track} coverRef={coverRef} size={size} camera={camera} playing={alive} />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </LandingCover>
  );
}

/**
 * Over an edge-to-edge cover the stage is the open space that shows it, down to where the title begins. It keeps
 * the cover's gestures: a swipe sideways changes the song. The finger's path goes to `swipe`, which moves the cover
 * behind and the title below. It takes the room it is given, or with `scrolling` the height that shows the cover.
 */
export function ImmersiveStage({ audio, swipe, markSwipe, compact, scrolling = false }) {
  const { reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { canNext, skip } = audio;
  const space = immersiveStageHeight(immersiveCoverHeight(width, height, insets.bottom), insets.top, compact);
  const gesture = useMemo(() => {
    const go = delta => {
      markSwipe(delta);
      impact();
      skip(delta);
    };
    return Gesture.Pan().activeOffsetX([-16, 16]).failOffsetY([-18, 18])
      .onUpdate(event => {
        // With no next song it gives way only a little.
        const blocked = event.translationX < 0 && !canNext;
        swipe.set(reduceMotion ? 0 : event.translationX * (blocked ? .22 : 1));
      })
      .onEnd(event => {
        const turn = swipeTurn(event.translationX, event.velocityX, width * .22, flickVelocity);
        if (turn < 0 || (turn > 0 && canNext)) scheduleOnRN(go, turn);
      })
      .onFinalize(event => { swipe.set(reduceMotion ? 0 : withSpring(0, { ...springs.snap, velocity: event.velocityX * .3 })); });
  }, [canNext, markSwipe, reduceMotion, skip, swipe, width]);
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} accessible={false} style={[ui.immersive, scrolling ? { height: space } : ui.fill]} />
    </GestureDetector>
  );
}

const ui = StyleSheet.create({
  immersive: { width: '100%' },
  fill: { flex: 1 },
});
