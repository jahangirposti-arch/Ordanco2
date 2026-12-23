import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate, ReduceMotion, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue,
  withDelay, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { formatTime } from '../catalog/catalog.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';

const PreviewTime = Animated.createAnimatedComponent(TextInput);
const railHeight = 22;
const previewWidth = 78;
const settle = { duration: 180, dampingRatio: 1, overshootClamping: true };

function holdPosition(pending, seconds) {
  'worklet';
  // Keep the target visible while the native player reports the new position.
  pending.set(seconds);
  pending.set(withDelay(1400, withTiming(-1, { duration: 0 }), ReduceMotion.Never));
}

/** A thick bar with no thumb, which grows under the finger. `center` goes between the two times (the format of what plays). */
export function PlaybackTimeline({ currentTime, duration, canSeek, onSeek, revision, center = null }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const clock = [ui.time, { color: alpha(color.ink, .86) }];
  const width = useSharedValue(0);
  const playbackTime = useSharedValue(currentTime);
  const dragging = useSharedValue(-1);
  const pending = useSharedValue(-1);

  useEffect(() => { playbackTime.set(currentTime); }, [currentTime, playbackTime]);

  useAnimatedReaction(() => playbackTime.get(), actual => {
    const target = pending.get();
    if (target >= 0 && Math.abs(actual - target) < .75) pending.set(-1);
  });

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
    const tap = Gesture.Tap().enabled(canSeek).maxDistance(9)
      .onEnd((event, completed) => { if (completed) seekAt(event.x); });
    return Gesture.Race(drag, tap);
  }, [canSeek, dragging, duration, onSeek, pending, revision, width]);

  const displayTime = useDerivedValue(() => {
    if (dragging.get() >= 0) return dragging.get();
    return pending.get() >= 0 ? pending.get() : playbackTime.get();
  });
  const fraction = useDerivedValue(() => duration > 0 ? Math.min(1, Math.max(0, displayTime.get() / duration)) : 0);
  const expanded = useDerivedValue(() => dragging.get() >= 0 || pending.get() >= 0);
  const emphasis = useDerivedValue(() => {
    const target = expanded.get() ? 1 : 0;
    return reduceMotion ? target : withSpring(target, settle);
  });

  const bar = useAnimatedStyle(() => {
    const height = interpolate(emphasis.get(), [0, 1], [9, 15]);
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
        accessibilityActions={canSeek ? [{ name: 'increment', label: 'Avanzar 10 segundos' }, { name: 'decrement', label: 'Retroceder 10 segundos' }] : []}
        onAccessibilityAction={event => {
          if (!canSeek) return;
          const action = event.nativeEvent.actionName;
          if (action !== 'increment' && action !== 'decrement') return;
          const seconds = Math.min(duration, Math.max(0, currentTime + (action === 'increment' ? 10 : -10)));
          holdPosition(pending, seconds);
          onSeek(seconds, revision);
        }}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={ui.content}>
          <View style={[styles.seekRail, { height: railHeight }]}>
            <Animated.View style={[styles.seekTrack, { backgroundColor: alpha(color.ink, .3) }, bar]}>
              <Animated.View style={[styles.seekFill, fill]} />
            </Animated.View>
          </View>
          <View style={styles.seekClocks}>
            <Animated.View style={[styles.times, ui.times, clocks]}>
              <Text maxFontSizeMultiplier={1.4} style={clock}>{formatTime(currentTime)}</Text>
              {center ? <View style={ui.center}>{center}</View> : null}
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
  times: { paddingHorizontal: 6 },
  time: { fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'], includeFontPadding: false },
  center: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
});
