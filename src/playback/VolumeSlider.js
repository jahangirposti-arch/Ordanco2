import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { SystemVolumeView, systemVolume } from './systemVolume.js';

const settle = { duration: 180, dampingRatio: 1, overshootClamping: true };
const glide = { duration: 140 };
const steps = 20;
const pointer = Platform.OS === 'web';

/**
 * The volume bar of the player: the phone's own volume where the app can move it (systemVolume.js), which it then follows
 * as the buttons of the phone change it; else a level of the app's own. `volume` is that level and how to keep it.
 */
export function VolumeControl({ volume, onPreview, large = false }) {
  if (SystemVolumeView) return <SystemVolume large={large} />;
  return <VolumeSlider large={large} value={volume.value} onPreview={onPreview} onChange={volume.onChange} />;
}

function SystemVolume({ large }) {
  const phone = useRef(null);
  const [level, setLevel] = useState(systemVolume);
  // The view may have just left with the player.
  const move = useCallback(next => Promise.resolve(phone.current?.setVolume(next)).catch(() => null), []);
  // A phone may go by steps, or refuse: once the finger lets go, the bar rests where the volume really is.
  const settle = useCallback(async next => {
    setLevel(next);
    const moved = await move(next);
    setLevel(moved ?? systemVolume());
  }, [move]);
  return <>
    <SystemVolumeView ref={phone} pointerEvents="none" style={ui.unseen} onVolume={event => setLevel(event.nativeEvent.volume)} />
    <VolumeSlider large={large} system value={level} onPreview={move} onChange={settle} />
  </>;
}

/**
 * The bar itself. The music follows the finger (`onPreview`), and the level is kept when
 * it lets go (`onChange`). It has no thumb: the bar grows under the finger, as the timeline does. `large` is the one for
 * the car, and `system` the one that moves the volume of the phone. A drag starts it from where it was, so that a touch never jumps to full volume; a tap goes a step that way.
 * A mouse knows where it points: there it goes where it is clicked. `plain` is the bar alone, for who draws its icon.
 */
export function VolumeSlider({ value, onPreview, onChange, large = false, system = false, plain = false }) {
  const { color, reduceMotion } = useFolioTheme();
  const level = useSharedValue(value);
  const width = useSharedValue(1);
  const from = useSharedValue(0);
  const held = useSharedValue(false);
  // The phone's buttons go by steps, and the bar glides from one to the next.
  useEffect(() => { if (!held.get()) level.set(system && !reduceMotion ? withTiming(value, glide) : value); }, [held, level, reduceMotion, system, value]);
  // The engine hears about each hundredth, not about each frame.
  useAnimatedReaction(() => (held.get() ? Math.round(level.get() * 100) : -1), (now, before) => {
    if (now >= 0 && now !== before) scheduleOnRN(onPreview, now / 100);
  });

  const gesture = useMemo(() => {
    const keep = next => {
      onPreview(next);
      onChange(next);
    };
    const drag = Gesture.Pan().maxPointers(1).activeOffsetX([-4, 4]).failOffsetY([-12, 12])
      .onStart(event => { from.set(pointer ? (event.x - event.translationX) / width.get() : level.get()); held.set(true); })
      .onUpdate(event => { level.set(Math.min(1, Math.max(0, from.get() + event.translationX / width.get()))); })
      .onFinalize((_, finished) => {
        if (!held.get()) return;
        held.set(false);
        const next = Math.round((finished ? level.get() : Math.min(1, Math.max(0, from.get()))) * 100) / 100;
        level.set(next);
        scheduleOnRN(keep, next);
      });
    const tap = Gesture.Tap().maxDistance(8).onEnd((event, finished) => {
      if (!finished) return;
      const pointed = event.x / width.get();
      const towards = pointed > level.get() ? 1 : -1;
      const next = Math.min(1, Math.max(0, pointer ? Math.round(pointed * 100) / 100 : (Math.round(level.get() * 10) + towards) / 10));
      level.set(next);
      scheduleOnRN(keep, next);
    });
    return Gesture.Race(drag, tap);
  }, [from, held, level, onChange, onPreview, width]);

  const emphasis = useDerivedValue(() => (reduceMotion ? Number(held.get()) : withSpring(Number(held.get()), settle)));
  const [thin, thick] = large ? [14, 20] : plain ? [4, 8] : [7, 12];
  const bar = useAnimatedStyle(() => ({ height: interpolate(emphasis.get(), [0, 1], [thin, thick]) }));
  const fill = useAnimatedStyle(() => ({ width: `${100 * level.get()}%` }));
  const step = by => {
    const next = Math.min(1, Math.max(0, Math.round((value + by / steps) * steps) / steps));
    onPreview(next);
    onChange(next);
  };
  const icon = large ? 24 : 15;
  const tint = alpha(color.ink, .72);
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={system ? 'Volumen' : 'Volumen de Ondarco'} accessibilityHint={system ? undefined : pointer ? 'Se suma al volumen de Windows' : 'Se suma al volumen del teléfono'}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100), text: `${Math.round(value * 100)} %` }}
      accessibilityActions={[{ name: 'increment', label: 'Subir' }, { name: 'decrement', label: 'Bajar' }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'increment') step(1);
        else if (event.nativeEvent.actionName === 'decrement') step(-1);
      }}
      style={[ui.row, { height: large ? 48 : volumeHeight, gap: large ? 14 : 10 }]}>
      {plain ? null : <Ionicons accessible={false} name={value > 0 ? 'volume-low' : 'volume-mute'} size={icon} color={tint} />}
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={ui.touch} onLayout={event => width.set(Math.max(1, event.nativeEvent.layout.width))}>
          <Animated.View pointerEvents="none" style={[ui.bar, { backgroundColor: alpha(color.ink, .28) }, bar]}>
            <Animated.View style={[ui.fill, { backgroundColor: color.ink }, fill]} />
          </Animated.View>
        </View>
      </GestureDetector>
      {plain ? null : <Ionicons accessible={false} name="volume-high" size={icon} color={tint} />}
    </View>
  );
}

/** How much taller the controls are with it. */
export const volumeHeight = 34;

const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  touch: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  bar: { borderRadius: 10, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  unseen: { position: 'absolute', width: 1, height: 1 },
});
