import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { formatTime } from '../catalog/catalog.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { holdPosition } from './PlaybackTimeline.js';
import { useChorus } from './useChorus.js';
import { usePlaybackTime } from './usePlaybackTime.js';

const settle = { duration: 160, dampingRatio: 1, overshootClamping: true };
const thin = 4;
const thick = 8;
const bubbleWidth = 44;
const jump = 10;

/**
 * The timeline in the bar of a computer: thin, in one line with its two times. Under the pointer it grows and says the moment
 * it is over; a click goes there, and so does letting go of a drag. The chorus is marked on it, as on the one of Now Playing.
 */
export function BarTimeline({ audio }) {
  const { color, reduceMotion } = useFolioTheme();
  const { status, session, canSeek, seekTo } = audio;
  const { duration } = status;
  const { revision } = session;
  const { currentTime } = usePlaybackTime(audio);
  const chorus = useChorus(audio);
  const sung = useMemo(() => (duration > 0 ? chorus.filter(({ start }) => start < duration - 1) : []), [chorus, duration]);
  const width = useSharedValue(1);
  const played = useSharedValue(currentTime);
  // In seconds, or -1: where the pointer is, where it drags to, and where the player was just asked to go.
  const over = useSharedValue(-1);
  const dragging = useSharedValue(-1);
  const pending = useSharedValue(-1);
  const [told, setTold] = useState(-1);
  useEffect(() => { played.set(currentTime); }, [currentTime, played]);
  useAnimatedReaction(() => played.get(), actual => {
    const target = pending.get();
    if (target >= 0 && Math.abs(actual - target) < .75) pending.set(-1);
  });
  const pointed = useDerivedValue(() => (dragging.get() >= 0 ? dragging.get() : over.get()));
  useAnimatedReaction(() => Math.floor(pointed.get()), (now, before) => { if (now >= 0 && now !== before) scheduleOnRN(setTold, now); });
  const shown = useDerivedValue(() => (dragging.get() >= 0 ? dragging.get() : pending.get() >= 0 ? pending.get() : played.get()));
  const awake = useDerivedValue(() => {
    const target = pointed.get() >= 0 ? 1 : 0;
    return reduceMotion ? target : withSpring(target, settle);
  });

  const gesture = useMemo(() => {
    function at(x) {
      'worklet';
      return Math.min(1, Math.max(0, x / width.get())) * duration;
    }
    function go(x) {
      'worklet';
      const seconds = at(x);
      holdPosition(pending, seconds);
      scheduleOnRN(seekTo, seconds, revision);
    }
    const hover = Gesture.Hover().enabled(canSeek).onBegin(event => { over.set(at(event.x)); }).onUpdate(event => { over.set(at(event.x)); }).onFinalize(() => { over.set(-1); });
    const drag = Gesture.Pan().enabled(canSeek).maxPointers(1).activeOffsetX([-3, 3])
      .onStart(event => { dragging.set(at(event.x)); })
      .onUpdate(event => { dragging.set(at(event.x)); })
      .onEnd((event, completed) => { if (completed) go(event.x); })
      .onFinalize(() => { dragging.set(-1); });
    const click = Gesture.Tap().enabled(canSeek).maxDuration(4000).onEnd((event, completed) => { if (completed) go(event.x); });
    return Gesture.Simultaneous(hover, Gesture.Race(drag, click));
  }, [canSeek, dragging, duration, over, pending, revision, seekTo, width]);

  const rail = useAnimatedStyle(() => ({ height: thin + (thick - thin) * awake.get() }));
  const fill = useAnimatedStyle(() => ({ width: `${duration > 0 ? 100 * Math.min(1, Math.max(0, shown.get() / duration)) : 0}%` }));
  const bubble = useAnimatedStyle(() => {
    const x = duration > 0 ? width.get() * Math.max(0, pointed.get()) / duration : 0;
    return { opacity: awake.get(), transform: [{ translateX: Math.max(0, Math.min(width.get() - bubbleWidth, x - bubbleWidth / 2)) }] };
  });
  const step = by => {
    // From where it was just asked to go, if it has not got there yet: two in a row are twenty seconds.
    const from = pending.get() >= 0 ? pending.get() : currentTime;
    const seconds = Math.min(duration, Math.max(0, from + by));
    holdPosition(pending, seconds);
    seekTo(seconds, revision);
  };
  const clock = [ui.clock, { color: color.soft }];
  return (
    <View style={ui.row}>
      <Text style={[clock, ui.start]}>{formatTime(currentTime)}</Text>
      <GestureDetector gesture={gesture}>
        <View collapsable={false} accessible style={ui.touch} onLayout={event => width.set(Math.max(1, event.nativeEvent.layout.width))}
          accessibilityRole={canSeek ? 'adjustable' : 'progressbar'} accessibilityLabel="Posición de reproducción"
          accessibilityValue={duration > 0 ? { min: 0, max: Math.round(duration), now: Math.round(Math.min(currentTime, duration)), text: formatTime(currentTime) + ' de ' + formatTime(duration) } : undefined}
          accessibilityActions={canSeek ? [{ name: 'increment', label: 'Avanzar 10 segundos' }, { name: 'decrement', label: 'Retroceder 10 segundos' }] : undefined}
          onAccessibilityAction={event => {
            if (!canSeek) return;
            if (event.nativeEvent.actionName === 'increment') step(jump);
            else if (event.nativeEvent.actionName === 'decrement') step(-jump);
          }}>
          <Animated.View pointerEvents="none" style={[ui.rail, { backgroundColor: alpha(color.ink, .24) }, rail]}>
            {sung.map(({ start, end }) => <View key={start} style={[ui.part, { backgroundColor: color.accent, left: `${100 * start / duration}%`,
              width: `${100 * (Math.min(end, duration) - start) / duration}%` }]} />)}
            <Animated.View style={[ui.fill, { backgroundColor: color.ink }, fill]} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[ui.bubble, { backgroundColor: color.ink }, bubble]}>
            <Text style={[ui.clock, ui.told, { color: color.paper }]}>{told >= 0 ? formatTime(told) : ''}</Text>
          </Animated.View>
        </View>
      </GestureDetector>
      <Text style={clock}>{duration > 0 ? formatTime(duration) : ''}</Text>
    </View>
  );
}

const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 10 },
  touch: { flex: 1, height: 20, justifyContent: 'center' },
  rail: { borderRadius: 4, overflow: 'hidden' },
  part: { position: 'absolute', top: 0, bottom: 0 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  clock: { minWidth: 34, fontSize: 11, lineHeight: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  start: { textAlign: 'right' },
  told: { textAlign: 'center' },
  bubble: { position: 'absolute', left: 0, bottom: 17, width: bubbleWidth, height: 20, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
});
