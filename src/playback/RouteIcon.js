import React, { useState } from 'react';
import Animated, { FadeIn, Keyframe } from 'react-native-reanimated';
import { GlideIcon } from '../components/glide.js';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations } from '../theme/tokens.js';

/** @type {Record<import('./audioRoute.js').RouteKind, { set: 'feather' | 'ionicons' | 'material', name: string, scale?: number }>} */
const icons = {
  phone: { set: 'feather', name: 'speaker' }, airpods: { set: 'material', name: 'earbuds', scale: 1.12 }, headphones: { set: 'feather', name: 'headphones' },
  car: { set: 'ionicons', name: 'car-sport', scale: 1.14 }, speaker: { set: 'material', name: 'speaker-wireless', scale: 1.1 }, tv: { set: 'feather', name: 'tv' },
};
const arrives = new Keyframe({
  0: { opacity: 0, transform: [{ scale: .6 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: curves.easeOut },
}).duration(durations.emphasis);

/** What the music sounds through, which changes as it does: the phone, some AirPods, other headphones, the car… */
export function RouteIcon({ kind, size, color }) {
  const reduceMotion = useFolioTheme()?.reduceMotion;
  const [first] = useState(kind);
  const [changed, setChanged] = useState(false);
  if (!changed && kind !== first) setChanged(true);
  const { set, name, scale = 1 } = icons[kind];
  return (
    <Animated.View key={kind} pointerEvents="none" entering={changed ? (reduceMotion ? FadeIn.duration(durations.fast) : arrives) : undefined}>
      <GlideIcon set={set} name={name} size={Math.round(size * scale)} color={color} />
    </Animated.View>
  );
}
