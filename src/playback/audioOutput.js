import React, { useState } from 'react';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, Keyframe } from 'react-native-reanimated';
import { showAlert } from '../components/AppAlert.js';
import { GlideIcon } from '../components/glide.js';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations } from '../theme/tokens.js';
import { createRouteStore, routeLabel, useRoute } from './audioRoute.js';

const moduleName = 'FolioAudioRoute';
const isMobile = Platform.OS === 'android' || Platform.OS === 'ios';
/** @type {({ supportsOutputPicker: boolean, showOutputPicker?: () => Promise<boolean> } & import('./audioRoute.js').RouteModule) | null} */
const audioRoute = isMobile ? requireOptionalNativeModule(moduleName) : null;
const ApplePicker = Platform.OS === 'ios' && audioRoute?.supportsOutputPicker
  ? requireNativeView(moduleName, 'FolioAudioRouteView')
  : null;

const routes = createRouteStore(audioRoute);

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
function RouteIcon({ kind, size, color }) {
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

function showSystemInstructions() {
  showAlert('Salida de audio', Platform.OS === 'ios'
    ? 'Abre el Centro de control y toca AirPlay en el panel de reproducción.'
    : 'Mientras suena una canción, abre las notificaciones y toca el selector de salida en los controles multimedia.');
}

async function openOutputPicker() {
  try {
    if (audioRoute?.supportsOutputPicker && await audioRoute.showOutputPicker?.()) return;
  } catch {
    // System implementations can decline to show the picker when the app is not in the foreground.
  }
  showSystemInstructions();
}

/**
 * The audio output picker, as large as `controlStyle` says and in `tint`, or the page's ink. Its icon is the output in use,
 * where the app can know it (audioRoute.js); else the system's own, or a speaker. With `caption`, a short label
 * under the icon, in a column that takes `columnStyle`.
 */
export function AudioOutputControl({ caption, captionStyle, columnStyle, controlStyle, tint, iconSize = 21 } = {}) {
  const theme = /** @type {{ color: { ink: string, accent: string, wash: string, soft: string } } | null} */ (useFolioTheme());
  const route = useRoute(routes);
  if (!isMobile || !theme) return null;
  const { color } = theme;
  const ink = tint ?? color.ink;
  const label = caption ? <View pointerEvents="none"><Text style={[styles.caption, { color: color.soft }, captionStyle]} maxFontSizeMultiplier={1.2}
    numberOfLines={1}>{caption}</Text></View> : null;

  const icon = <RouteIcon kind={route?.kind ?? 'phone'} size={iconSize} color={ink} />;

  if (ApplePicker) {
    // The system's button draws an icon of its own, always the same: where the output is known, it goes unseen under the app's.
    // It is still the one that is pressed, and that a screen reader finds.
    const own = routes.tells;
    const button = <ApplePicker iconTint={own ? 'transparent' : ink} activeIconTint={own ? 'transparent' : color.accent}
      style={[styles.control, controlStyle, label && styles.reach]} />;
    const picker = own ? <View>{button}<View aria-hidden pointerEvents="none" style={styles.over}>{icon}</View></View> : button;
    return label ? <View accessibilityLabel="Salida de audio" style={[styles.column, columnStyle]}>{picker}{label}</View> : picker;
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={routeLabel(route)} onPress={openOutputPicker}
      style={({ pressed }) => [label ? [styles.column, columnStyle] : [styles.control, controlStyle], pressed && { opacity: .62 }]}>
      <View style={[styles.control, controlStyle]}>{icon}</View>
      {label}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  control: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  column: { minWidth: 56, alignItems: 'center' },
  // The system's button only answers inside its own frame: it is taller than it looks, and reaches over its label.
  reach: { height: 48, marginVertical: -10 },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: '600', marginTop: 2 },
});
