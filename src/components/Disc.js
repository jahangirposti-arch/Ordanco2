import React from 'react';
import { StyleSheet } from 'react-native';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { PressableScale } from './motion.js';

/** A round button over a picture, in the ink of the page: seen through, and drawn by the app, so that it can come and go with what it is on. */
export function Disc({ label, onPress, size, selected, disabled = false, style, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} scaleTo={.9}
      style={[ui.disc, { minWidth: size, height: size, borderRadius: size / 2, backgroundColor: alpha(color.ink, .12), borderColor: alpha(color.ink, .18) }, disabled && styles.disabled, style]}>
      {children}
    </PressableScale>
  );
}

const ui = StyleSheet.create({
  disc: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
