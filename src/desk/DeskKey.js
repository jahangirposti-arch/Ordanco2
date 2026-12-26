import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFolioTheme } from '../theme/appearance.js';

/** On a computer only what plays is round: everything else that is pressed is a key, with these corners. */
export const keyRadius = 8;

// The edge that moves the window is under them, and lets them be pressed (desktop/bridge/surface.js).
export const inTitle = { dataSet: { nodrag: '' } };

/**
 * A key of the window: an icon alone, or with its word. `on` is whether what it opens is open.
 * @param {{ icon?: string, set?: 'feather' | 'ionicons', label: string, text?: string, size?: number, iconSize?: number, on?: boolean, disabled?: boolean, tint?: string, onPress: (event?: any) => void, style?: any, more?: object }} props
 */
export function DeskKey({ icon, set = 'feather', label, text, size = 30, iconSize = 17, on = false, disabled = false, tint, onPress, style, more }) {
  const { color, styles } = useFolioTheme();
  const Icons = /** @type {any} */ (set === 'ionicons' ? Ionicons : Feather);
  const ink = on ? color.accent : tint ?? color.soft;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected: on || undefined }} disabled={disabled} onPress={onPress} {...more}
      style={({ pressed }) => [ui.key, { height: size, minWidth: size }, text && ui.worded, on && { backgroundColor: color.ink + '14' }, pressed && styles.pressed, disabled && styles.disabled, style]}>
      {icon ? <Icons accessible={false} name={icon} size={iconSize} color={ink} /> : null}
      {text ? <Text numberOfLines={1} style={[ui.text, { color: on ? color.accent : color.ink }]}>{text}</Text> : null}
    </Pressable>
  );
}

const ui = StyleSheet.create({
  key: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: keyRadius },
  worded: { gap: 7, paddingHorizontal: 10 },
  // The last letter goes a little past its own width.
  text: { fontSize: 13, lineHeight: 18, fontWeight: '600', paddingEnd: 1 },
});
