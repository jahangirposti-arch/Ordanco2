import React from 'react';
import { StyleSheet } from 'react-native';
import { selection } from '../components/haptics.js';
import { PressableScale } from '../components/motion.js';
import { outputNow, useOutputs } from '../desk/outputs.js';
import { openStage } from '../desk/stage.js';
import { useFolioTheme } from '../theme/appearance.js';
import { routeLabel } from './audioRoute.js';
import { RouteIcon } from './RouteIcon.js';

/** The choice of where it sounds, on Windows: its icon is the output in use, and it opens the sheet with all of them (OutputSheet). */
export function AudioOutputControl({ controlStyle, tint, iconSize = 21 } = {}) {
  const { color } = useFolioTheme();
  const route = outputNow(useOutputs());
  // Of a computer, «este teléfono» is no name for its speakers.
  const label = route.name ? `Salida de audio: ${route.name}` : routeLabel(null);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} scaleTo={.92} onPress={() => { selection(); openStage('output'); }} style={[ui.control, controlStyle]}>
      <RouteIcon kind={route.kind} size={iconSize} color={tint ?? color.ink} />
    </PressableScale>
  );
}

const ui = StyleSheet.create({ control: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' } });
