import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { bubbleSizes, enterBodies, moveBodies, nameOnBubble, nameRoom, roomFor } from '../library/tasteBubbles.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';
import { CreatorAvatar } from './Artwork.js';
import { PressableScale } from './motion.js';

// A bubble is drawn at this size and brought to its own by its scale: nothing is laid out again while they move.
const drawn = 136;
const tile = 84;
// What one that goes away takes to shrink to nothing.
const shrinking = 420;

const actions = [{ name: 'longpress', label: 'Quitar de aquí' }];

/** What a press does, the same on a bubble and on a portrait of the still page. */
function pressing({ artist, onToggle, onAway }) {
  return {
    accessibilityRole: /** @type {'checkbox'} */ ('checkbox'), accessibilityLabel: artist.name, accessibilityState: { checked: artist.picked },
    accessibilityActions: actions, onAccessibilityAction: ({ nativeEvent }) => { if (nativeEvent.actionName === 'longpress') onAway(artist.id); },
    onPress: () => onToggle(artist.id), onLongPress: artist.picked ? undefined : () => onAway(artist.id),
  };
}

function Bubble({ artist, bodies, leaving, onToggle, onAway }) {
  const { color } = useFolioTheme();
  const { id, name, picked } = artist;
  const { text, size } = nameOnBubble(name);
  const style = useAnimatedStyle(() => {
    const body = bodies.get().find(entry => entry.id === id);
    // It is placed by the frame after it comes in.
    if (!body) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: .01 }] };
    return { opacity: 1, transform: [{ translateX: body.x - drawn / 2 }, { translateY: body.y - drawn / 2 }, { scale: Math.max(.01, 2 * body.r / drawn) }] };
  });
  return (
    <Animated.View pointerEvents={leaving ? 'none' : 'auto'} style={[ui.bubble, style]}>
      <PressableScale {...pressing({ artist, onToggle, onAway })} scaleTo={.92} style={[ui.ball, { borderColor: picked ? color.accent : color.line, borderWidth: picked ? 5 : StyleSheet.hairlineWidth }]}>
        <CreatorAvatar creator={artist} size={drawn} />
        <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(0, 0, 0, .8)']} locations={[.35, 1]} style={StyleSheet.absoluteFill} />
        <Text allowFontScaling={false} numberOfLines={/\s/.test(text) ? 2 : 1} style={[ui.name, { fontSize: size, lineHeight: Math.round(size * 1.2) }]}>{text}</Text>
      </PressableScale>
      {picked ? <View pointerEvents="none" style={[ui.badge, { backgroundColor: color.accent }]}><Feather accessible={false} name="check" size={22} color={color.onAccent} /></View> : null}
    </Animated.View>
  );
}

/** The bubbles where nothing moves (Reduce Motion, a screen reader, very large text): a page of portraits. */
function StillBubbles({ artists, onToggle, onAway }) {
  const { color, styles } = useFolioTheme();
  return (
    <View style={ui.still}>
      {artists.map(artist => (
        <Pressable key={artist.id} {...pressing({ artist, onToggle, onAway })} style={({ pressed }) => [ui.tile, pressed && styles.pressed]}>
          <View style={[ui.portrait, { borderColor: artist.picked ? color.accent : 'transparent' }]}>
            <CreatorAvatar creator={artist} size={tile} />
            {artist.picked ? <View style={[ui.mark, { backgroundColor: color.accent }]}><Feather accessible={false} name="check" size={14} color={color.onAccent} /></View> : null}
          </View>
          <Text numberOfLines={2} style={[styles.muted, ui.under, artist.picked && { color: color.ink }]}>{artist.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Those who were there a moment ago, for as long as they take to shrink. */
function useLeaving(artists) {
  const [before, setBefore] = useState(artists);
  const [leaving, setLeaving] = useState([]);
  if (before !== artists) {
    const here = new Set(artists.map(artist => artist.id));
    setBefore(artists);
    setLeaving([...leaving, ...before].filter((artist, index, list) => !here.has(artist.id) && list.findIndex(other => other.id === artist.id) === index));
  }
  useEffect(() => {
    if (!leaving.length) return undefined;
    const end = setTimeout(() => setLeaving([]), shrinking);
    return () => clearTimeout(end);
  }, [leaving]);
  return leaving;
}

function FloatingBubbles({ artists, height: asked, onToggle, onAway }) {
  const [width, setWidth] = useState(0);
  const height = width ? Math.max(asked, roomFor(artists, width)) : asked;
  const leaving = useLeaving(artists);
  const bodies = useSharedValue(/** @type {import('../library/tasteBubbles.js').Body[]} */ ([]));
  const clock = useSharedValue(0);
  const sizes = useMemo(() => (width ? [...bubbleSizes(artists, width, height), ...leaving.map(({ id }) => ({ id, near: null, to: 0 }))] : []), [artists, height, leaving, width]);
  useEffect(() => {
    bodies.modify(list => {
      'worklet';
      return enterBodies(list, sizes, width, height);
    });
  }, [bodies, height, sizes, width]);
  useFrameCallback(({ timeSincePreviousFrame }) => {
    if (!bodies.get().length) return;
    // After a frame that took long they go on from where they were, and do not jump.
    const seconds = Math.min(.032, (timeSincePreviousFrame ?? 16) / 1000);
    clock.set(clock.get() + seconds);
    bodies.set(moveBodies(bodies.get(), width, height, seconds, clock.get()));
  });
  return (
    <View onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))} style={{ height }}>
      {width ? leaving.map(artist => <Bubble key={artist.id} leaving artist={artist} bodies={bodies} onToggle={onToggle} onAway={onAway} />) : null}
      {width ? artists.map(artist => <Bubble key={artist.id} artist={artist} bodies={bodies} onToggle={onToggle} onAway={onAway} />) : null}
    </View>
  );
}

/** Artists that float in a place `height` tall and move aside for each other: a press picks one, which grows, and a long one sends it away. */
export function ArtistBubbles(props) {
  const { reduceMotion, screenReaderEnabled } = useFolioTheme();
  const { fontScale } = useWindowDimensions();
  const Bubbles = reduceMotion || screenReaderEnabled || fontScale >= 1.5 ? StillBubbles : FloatingBubbles;
  return <Bubbles {...props} />;
}

const ui = StyleSheet.create({
  bubble: { position: 'absolute', top: 0, left: 0, width: drawn, height: drawn },
  ball: { width: drawn, height: drawn, borderRadius: drawn / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  name: { position: 'absolute', width: nameRoom, bottom: 24, textAlign: 'center', color: '#fff', fontWeight: '700' },
  badge: { position: 'absolute', top: 2, right: 2, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  still: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', gap: spacing.md, paddingVertical: spacing.md },
  tile: { width: tile + 12, alignItems: 'center', gap: spacing.xs },
  portrait: { padding: 3, borderWidth: 3, borderRadius: (tile + 12) / 2 },
  mark: { position: 'absolute', top: 0, right: 0, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  under: { textAlign: 'center', marginTop: 0 },
});
