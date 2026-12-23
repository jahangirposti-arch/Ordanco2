import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const platformSupported = Platform.OS === 'ios' || Platform.OS === 'android';
let enabled = true;

/** Follows Ajustes → Accesibilidad → Vibración. */
export function setHapticsEnabled(value) {
  enabled = value !== false;
}

/** A value ticked past a step: tab, segment, chip, repeat mode. */
export function selection() {
  if (platformSupported && enabled) Haptics.selectionAsync().catch(() => {});
}

/** Something committed or snapped home: a drag drop, a track skip from a swipe. */
export function impact() {
  if (platformSupported && enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** An operation finished: saved, added, created. */
export function success() {
  if (platformSupported && enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
