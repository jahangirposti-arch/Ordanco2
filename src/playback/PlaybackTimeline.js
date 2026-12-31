import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn, interpolate, ReduceMotion, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue,
  withDelay, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { formatTime } from '../catalog/catalog.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, durations, fonts, springs } from '../theme/tokens.js';

const PreviewTime = Animated.createAnimatedComponent(TextInput);
const railHeight = 22;
const previewWidth = 78;
const noParts = [];
// The name of the chorus stands on its part of the bar, which is this thick at rest; a finger reaches it from above.
const nameHeight = 12;
const thickness = 7;
const barTop = (railHeight - thickness) / 2;
const nameReach = 18;
const nameSlop = 14;
const partIn = FadeIn.duration(durations.base);

/** Keep the target visible while the native player reports the new position. */
export function holdPosition(pending, seconds) {
  'worklet';
  pending.set(seconds);
  pending.set(withDelay(1400, withTiming(-1, { duration: 0 }), ReduceMotion.Never));
}

/** Where the name of a part starts: over the middle of it, and never past the ends of the bar. */
function nameLeft({ start, end }, duration, width, name) {
  'worklet';
  const middle = duration > 0 ? width * (start + Math.min(end, duration)) / 2 / duration : 0;
  return Math.max(0, Math.min(width - name, middle - name / 2));
}

/** The name of the chorus (or of what is played again most, `part.name`), small, over the part of the bar that is its. It is only read on the part that sounds or comes next. */
function PartName({ part, duration, width, nameWidth, shown, held, emphasis }) {
  const { color, reduceMotion } = useFolioTheme();
  const seen = useDerivedValue(() => {
    const target = shown.get() === part.start ? 1 : 0;
    return reduceMotion ? target : withTiming(target, { duration: durations.base });
  });
  const place = useAnimatedStyle(() => ({
    opacity: nameWidth.get() > 0 ? seen.get() * (1 - emphasis.get()) * (held.get() ? .5 : 1) : 0,
    transform: [{ translateX: nameLeft(part, duration, width.get(), nameWidth.get()) }],
  }));
  return (
    <Animated.View style={[ui.name, place]} onLayout={event => nameWidth.set(event.nativeEvent.layout.width)}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[ui.nameText, { color: color.accent }]}>{part.name ?? 'estribillo'}</Text>
    </Animated.View>
  );
}

/**
 * A thick bar with no thumb, which grows under the finger. `center` goes between the two times (the format of what plays).
 * `parts` are the seconds where the chorus is sung: they are marked on the bar until the song has gone through them, with
 * its name over the one that sounds or comes next, which goes to it (`onPart`).
 */
export function PlaybackTimeline({ currentTime, duration, canSeek, onSeek, revision, center = null, parts = noParts, onPart }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const clock = [ui.time, { color: alpha(color.ink, .86) }];
  const width = useSharedValue(0);
  const playbackTime = useSharedValue(currentTime);
  const dragging = useSharedValue(-1);
  const pending = useSharedValue(-1);
  // How wide the name of the chorus is, and whether the finger is on it.
  const nameWidth = useSharedValue(0);
  const held = useSharedValue(false);
  // The lyrics may be those of a longer version.
  const sung = useMemo(() => (duration > 0 ? parts.filter(({ start }) => start < duration - 1) : parts), [duration, parts]);
  const starts = useMemo(() => sung.map(({ start }) => start), [sung]);

  useEffect(() => { playbackTime.set(currentTime); }, [currentTime, playbackTime]);

  useAnimatedReaction(() => playbackTime.get(), actual => {
    const target = pending.get();
    if (target >= 0 && Math.abs(actual - target) < .75) pending.set(-1);
  });

  const displayTime = useDerivedValue(() => {
    if (dragging.get() >= 0) return dragging.get();
    return pending.get() >= 0 ? pending.get() : playbackTime.get();
  });

  // Where the part whose name is read starts, or -1 once the last one is over.
  const shown = useDerivedValue(() => sung.find(({ end }) => end > displayTime.get())?.start ?? -1);

  const gesture = useMemo(() => {
    function position(x) {
      'worklet';
      const trackWidth = width.get();
      return trackWidth > 0 ? Math.min(1, Math.max(0, x / trackWidth)) * duration : -1;
    }
    function seekAt(x) {
      'worklet';
      const seconds = position(x);
      if (seconds < 0) return;
      holdPosition(pending, seconds);
      scheduleOnRN(onSeek, seconds, revision);
    }
    const drag = Gesture.Pan().enabled(canSeek).maxPointers(1).activeOffsetX([-5, 5]).failOffsetY([-10, 10])
      .onStart(event => { dragging.set(position(event.x)); })
      .onUpdate(event => { dragging.set(position(event.x)); })
      .onEnd((event, completed) => { if (completed) seekAt(event.x); })
      .onFinalize(() => { dragging.set(-1); });
    /** The part whose name is under the finger. */
    function named(event) {
      'worklet';
      const part = sung.find(({ start }) => start === shown.get());
      if (!part || event.y > barTop) return null;
      const left = nameLeft(part, duration, width.get(), nameWidth.get());
      return event.x > left - nameSlop && event.x < left + nameWidth.get() + nameSlop ? part : null;
    }
    const tap = Gesture.Tap().enabled(canSeek || sung.length > 0).maxDistance(9).hitSlop({ top: sung.length ? nameReach : 0, bottom: 8 })
      .onBegin(event => { held.set(named(event) !== null); })
      .onEnd((event, completed) => {
        if (!completed) return;
        const part = named(event);
        if (part) {
          holdPosition(pending, part.start);
          scheduleOnRN(onPart, part.start);
        } else if (canSeek && event.y >= 0) seekAt(event.x);
      })
      .onFinalize(() => { held.set(false); });
    return Gesture.Race(drag, tap);
  }, [canSeek, dragging, duration, held, nameWidth, onPart, onSeek, pending, revision, shown, sung, width]);
  const fraction = useDerivedValue(() => duration > 0 ? Math.min(1, Math.max(0, displayTime.get() / duration)) : 0);
  const expanded = useDerivedValue(() => dragging.get() >= 0 || pending.get() >= 0);
  const emphasis = useDerivedValue(() => {
    const target = expanded.get() ? 1 : 0;
    return reduceMotion ? target : withSpring(target, springs.thumb);
  });

  const bar = useAnimatedStyle(() => {
    const height = interpolate(emphasis.get(), [0, 1], [thickness, thickness * 2]);
    return { height, top: (railHeight - height) / 2 };
  });
  const fill = useAnimatedStyle(() => ({ width: `${100 * fraction.get()}%` }));
  const preview = useAnimatedStyle(() => ({
    opacity: emphasis.get(),
    transform: [
      { translateX: Math.max(0, Math.min(width.get() - previewWidth, width.get() * fraction.get() - previewWidth / 2)) },
      { translateY: -4 * (1 - emphasis.get()) },
    ],
  }));
  const clocks = useAnimatedStyle(() => ({ opacity: 1 - emphasis.get() }));
  const previewText = useAnimatedProps(() => {
    const time = formatTime(displayTime.get());
    return { text: time, defaultValue: time };
  });

  return (
    <GestureDetector gesture={gesture}>
      <View accessible collapsable={false} style={ui.touch} onLayout={event => width.set(event.nativeEvent.layout.width)}
        accessibilityRole={canSeek ? 'adjustable' : 'progressbar'} accessibilityLabel="Posición de reproducción"
        accessibilityState={{ disabled: !canSeek }}
        accessibilityValue={duration > 0 ? { min: 0, max: Math.round(duration), now: Math.round(Math.max(0, Math.min(currentTime, duration))),
          text: formatTime(currentTime) + ' de ' + formatTime(duration) } : undefined}
        accessibilityActions={[...canSeek ? [{ name: 'increment', label: 'Avanzar 10 segundos' }, { name: 'decrement', label: 'Retroceder 10 segundos' }] : [],
          ...starts.length ? [{ name: 'chorus', label: sung[0].name ? 'Ir a ' + sung[0].name : 'Ir al estribillo' }] : []]}
        onAccessibilityAction={event => {
          const action = event.nativeEvent.actionName;
          if (action === 'chorus') onPart(starts.find(start => start > currentTime + 1) ?? starts[0]);
          if (!canSeek) return;
          if (action !== 'increment' && action !== 'decrement') return;
          // From where it was just asked to go, if it has not got there yet: two in a row are twenty seconds.
          const from = pending.get() >= 0 ? pending.get() : currentTime;
          const seconds = Math.min(duration, Math.max(0, from + (action === 'increment' ? 10 : -10)));
          holdPosition(pending, seconds);
          onSeek(seconds, revision);
        }}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={ui.content}>
          {duration > 0 ? sung.map(part => (
            <PartName key={part.start} part={part} duration={duration} width={width} nameWidth={nameWidth} shown={shown} held={held} emphasis={emphasis} />
          )) : null}
          <View style={[styles.seekRail, { height: railHeight }]}>
            <Animated.View style={[styles.seekTrack, { backgroundColor: alpha(color.ink, .3) }, bar]}>
              {duration > 0 ? sung.map(({ start, end }) => (
                <Animated.View key={start} entering={reduceMotion ? undefined : partIn} style={[ui.part, { backgroundColor: color.accent,
                  left: `${100 * start / duration}%`, width: `${100 * (Math.min(end, duration) - start) / duration}%` }]} />
              )) : null}
              <Animated.View style={[styles.seekFill, fill]} />
            </Animated.View>
          </View>
          <View style={styles.seekClocks}>
            <Animated.View style={[styles.times, ui.times, clocks]}>
              <Text maxFontSizeMultiplier={1.4} style={clock}>{formatTime(currentTime)}</Text>
              <View style={ui.center}>{center}</View>
              <Text maxFontSizeMultiplier={1.4} style={clock}>{duration > 0 ? formatTime(duration) : ''}</Text>
            </Animated.View>
            {canSeek ? (
              <Animated.View style={[styles.seekPreview, { width: previewWidth }, preview]}>
                <PreviewTime editable={false} underlineColorAndroid="transparent" maxFontSizeMultiplier={1.4}
                  style={styles.seekPreviewText} animatedProps={previewText} />
              </Animated.View>
            ) : null}
          </View>
        </View>
      </View>
    </GestureDetector>
  );
}

const ui = StyleSheet.create({
  touch: { justifyContent: 'center', minHeight: 52, overflow: 'visible' },
  content: { gap: 6 },
  part: { position: 'absolute', top: 0, bottom: 0, borderRadius: 7 },
  // It stands on the bar: larger letters go up from there.
  name: { position: 'absolute', left: 0, top: barTop - nameHeight * 3, height: nameHeight * 3 - 2, justifyContent: 'flex-end' },
  nameText: { fontFamily: fonts.mono, fontSize: 10, lineHeight: nameHeight, includeFontPadding: false },
  times: { paddingHorizontal: 2 },
  time: { fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'], includeFontPadding: false },
  center: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
});
