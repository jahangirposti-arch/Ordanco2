import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useFolioTheme } from '../theme/appearance.js';
import { elevation, spacing, springs, touch } from '../theme/tokens.js';
import { selection } from './haptics.js';

const thumb = 26;
const groove = 5;

/**
 * A row of a ListGroup with a slider that goes by whole steps, from 0 to `max`: its name at one side, what it is set to at the
 * other (`say` puts a step into words) and the groove below. The thumb follows the finger and rests on a step; each one it
 * passes is felt and read at once, and the choice is kept when the finger lets go. A tap on the groove goes there.
 * @param {{ label: string, hint?: string, value: number, max: number, say: (step: number) => string, onChange: (step: number) => void, disabled?: boolean }} props
 */
export function SliderRow({ label, hint, value, max, say, onChange, disabled = false }) {
  const { color, styles, scheme, reduceMotion } = useFolioTheme();
  // The step under the finger, while there is one.
  const [passing, setPassing] = useState(/** @type {number | null} */ (null));
  const level = useSharedValue(value);
  const width = useSharedValue(thumb + 1);
  const from = useSharedValue(0);
  const held = useSharedValue(false);
  useEffect(() => { if (!held.get()) level.set(reduceMotion ? value : withSpring(value, springs.settle)); }, [held, level, reduceMotion, value]);
  useAnimatedReaction(() => (held.get() ? Math.round(level.get()) : -1), (now, before) => {
    if (now < 0 || now === before) return;
    scheduleOnRN(setPassing, now);
    if (before !== null && before >= 0) scheduleOnRN(selection);
  });

  const gesture = useMemo(() => {
    const keep = next => {
      setPassing(null);
      onChange(next);
    };
    const rest = next => {
      'worklet';
      level.set(reduceMotion ? next : withSpring(next, springs.settle));
      scheduleOnRN(keep, next);
    };
    const drag = Gesture.Pan().enabled(!disabled).maxPointers(1).activeOffsetX([-4, 4]).failOffsetY([-12, 12])
      .onStart(() => { from.set(level.get()); held.set(true); })
      .onUpdate(event => { level.set(Math.min(max, Math.max(0, from.get() + event.translationX / (width.get() - thumb) * max))); })
      .onFinalize((_, finished) => {
        if (!held.get()) return;
        held.set(false);
        rest(Math.round(finished ? level.get() : from.get()));
      });
    const tap = Gesture.Tap().enabled(!disabled).maxDistance(8).onEnd((event, finished) => {
      if (!finished) return;
      scheduleOnRN(selection);
      rest(Math.round(Math.min(1, Math.max(0, (event.x - thumb / 2) / (width.get() - thumb))) * max));
    });
    return Gesture.Race(drag, tap);
  }, [disabled, from, held, level, max, onChange, reduceMotion, width]);

  const fill = useAnimatedStyle(() => ({ width: thumb / 2 + (width.get() - thumb) * level.get() / max }));
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: (width.get() - thumb) * level.get() / max }] }));
  const step = by => {
    const next = Math.min(max, Math.max(0, value + by));
    if (next !== value) onChange(next);
  };
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled }}
      accessibilityValue={{ min: 0, max, now: value, text: say(value) }}
      accessibilityActions={[{ name: 'increment', label: 'Subir' }, { name: 'decrement', label: 'Bajar' }]}
      onAccessibilityAction={event => {
        if (disabled) return;
        if (event.nativeEvent.actionName === 'increment') step(1);
        else if (event.nativeEvent.actionName === 'decrement') step(-1);
      }}
      style={[ui.row, disabled && styles.disabled]}>
      <View style={ui.words}>
        <Text style={[styles.trackTitle, styles.grow]}>{label}</Text>
        <Text style={[styles.muted, ui.value, { color: color.accent }]}>{say(passing ?? value)}</Text>
      </View>
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={ui.touch} onLayout={event => width.set(Math.max(thumb + 1, event.nativeEvent.layout.width))}>
          <View pointerEvents="none" style={[ui.groove, { backgroundColor: color.lineStrong }]}>
            <Animated.View style={[ui.fill, { backgroundColor: color.accent }, fill]} />
          </View>
          <Animated.View pointerEvents="none" style={[ui.thumb, elevation(1, color), { backgroundColor: scheme === 'light' ? color.elevated : color.ink }, place]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const ui = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
  words: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  value: { marginTop: 0, fontVariant: ['tabular-nums'], fontWeight: '600' },
  touch: { minHeight: touch.min, justifyContent: 'center' },
  groove: { height: groove, borderRadius: groove / 2, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  thumb: { position: 'absolute', left: 0, width: thumb, height: thumb, borderRadius: thumb / 2 },
});
