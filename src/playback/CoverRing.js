import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { glide } from '../components/glide.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { ringTurn } from './ringTurn.js';
import { usePlaybackProgress } from './usePlaybackTime.js';

const line = 2.5;

/** The cover of the mini player in each of its forms: the disc, and the ring that goes round it. */
export const miniCover = Object.freeze({
  full: { disc: 38, ring: 46 }, compact: { disc: 32, ring: 40 },
});

/** One half of the ring: half a turn of line, seen through a window on its side. */
function Half({ side, turned, size, tint }) {
  const edge = side === 'first' ? ui.right : ui.left;
  return (
    <View style={[ui.half, edge, { width: size / 2, height: size }]}>
      <Animated.View style={[ui.half, edge, { width: size, height: size }, turned]}>
        <Animated.View style={[ui.arc, { borderRadius: size / 2, borderTopColor: tint, borderRightColor: tint }, glide]} />
      </Animated.View>
    </View>
  );
}

/**
 * The cover of the mini player, round as a record, inside a ring that tells how far into the song it is. It moves on the UI
 * thread, without drawing anything again. A live station has no end to go to, and no ring. Without `audio` it is the cover of a
 * song that does not play yet: its ring is empty.
 */
export function CoverRing({ audio, size, children }) {
  const { color } = useFolioTheme();
  return (
    <View style={[ui.box, { width: size, height: size }]}>
      {audio?.track?.live ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.ring]}>
        <Animated.View style={[ui.track, { borderRadius: size / 2, borderColor: alpha(color.ink, .18) }, glide]} />
        {audio ? <Arc audio={audio} size={size} tint={color.ink} /> : null}
      </View>}
      {children}
    </View>
  );
}

/** How far the song is, as the part of the ring that is drawn. */
function Arc({ audio, size, tint }) {
  const fraction = usePlaybackProgress(audio);
  // A half with nothing to show is not drawn: the end of its line would be seen in its window.
  const first = useAnimatedStyle(() => ({ opacity: fraction.get() > 0 ? 1 : 0, transform: [{ rotate: `${ringTurn(fraction.get()).first}deg` }] }));
  const second = useAnimatedStyle(() => ({ opacity: fraction.get() > .5 ? 1 : 0, transform: [{ rotate: `${ringTurn(fraction.get()).second}deg` }] }));
  return (
    <>
      <Half side="first" turned={first} size={size} tint={tint} />
      <Half side="second" turned={second} size={size} tint={tint} />
    </>
  );
}

const ui = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  // Clockwise in any language.
  ring: { direction: 'ltr' },
  half: { position: 'absolute', top: 0, overflow: 'hidden' },
  left: { left: 0 },
  right: { right: 0 },
  track: { ...StyleSheet.absoluteFill, borderWidth: line },
  arc: { flex: 1, borderWidth: line, borderColor: 'transparent' },
});
