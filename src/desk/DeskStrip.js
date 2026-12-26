import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Brand } from '../app/Navigation.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { askFieldId, askWords } from './CommandPalette.js';
import { DeskKey, inTitle, keyRadius } from './DeskKey.js';
import { toggleStage } from './stage.js';

// What the buttons of the window take of its edge, at the end.
const windowButtons = 142;

/**
 * The upper edge of the window, which is also its bar: the logo, the way back and forth, the field everything is looked for and
 * asked for from, and the other two shapes the player has. It moves the window from wherever there is no key. `asked` is what the
 * page shows the results of, which stays written there, and `onClear` leaves them. A window as narrow as a phone only has the keys,
 * at its end: there Buscar is in the dock.
 */
export function DeskStrip({ height, side, wide, folded, canBack, canForward, hasTrack, asked = '', onClear, onStep, onFold, onDisc, onRoom }) {
  const { color, styles } = useFolioTheme();
  const steps = <View style={ui.keys} {...inTitle}>
    <DeskKey icon="chevron-left" iconSize={20} label="Atrás (Alt + ←)" disabled={!canBack} tint={color.ink} onPress={() => onStep(-1)} />
    <DeskKey icon="chevron-right" iconSize={20} label="Adelante (Alt + →)" disabled={!canForward} tint={color.ink} onPress={() => onStep(1)} />
  </View>;
  const shapes = <View style={ui.keys} {...inTitle}>
    <DeskKey set="ionicons" icon="disc-outline" iconSize={19} label="Disco flotante (Ctrl + Mayús + D)" disabled={!hasTrack} onPress={onDisc} />
    <DeskKey set="ionicons" icon="tv-outline" iconSize={17} label="Modo sala (Ctrl + Mayús + S)" disabled={!hasTrack} onPress={onRoom} />
  </View>;
  if (!wide) return <View pointerEvents="box-none" style={[ui.strip, ui.narrow, { height }]}>{steps}{shapes}</View>;
  return (
    <View pointerEvents="box-none" style={[ui.strip, { height }]}>
      <View pointerEvents="box-none" style={[ui.start, { width: folded ? undefined : side }]}>
        <View pointerEvents="none" style={styles.grow}><Brand markOnly={folded} /></View>
        <View {...inTitle}><DeskKey icon="sidebar" iconSize={16} label={folded ? 'Desplegar la biblioteca (Ctrl + B)' : 'Plegar la biblioteca (Ctrl + B)'} onPress={onFold} /></View>
      </View>
      {steps}
      <View pointerEvents="box-none" style={ui.centre}>
        <View style={ui.field} {...inTitle}>
          <Pressable nativeID={askFieldId} accessibilityRole="button" accessibilityLabel={asked ? `Buscar otra cosa que «${asked}»` : askWords} accessibilityHint="Ctrl + K" onPress={() => toggleStage('commands', { text: asked })}
            style={({ pressed }) => [ui.command, { backgroundColor: alpha(color.ink, .06), borderColor: alpha(color.ink, .1) }, pressed && styles.pressed]}>
            <Feather accessible={false} name="search" size={14} color={asked ? color.ink : color.soft} />
            <Text numberOfLines={1} style={[ui.ask, { color: asked ? color.ink : color.soft }]}>{asked || askWords}</Text>
            {asked ? null : <Text style={[ui.shortcut, { color: color.soft }]}>Ctrl K</Text>}
          </Pressable>
          {asked ? <View style={ui.clear}><DeskKey icon="x" iconSize={15} size={26} label="Quitar la búsqueda" onPress={onClear} /></View> : null}
        </View>
      </View>
      {shapes}
    </View>
  );
}

const ui = StyleSheet.create({
  strip: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5, flexDirection: 'row', alignItems: 'center', paddingEnd: windowButtons, gap: 8 },
  narrow: { justifyContent: 'space-between', paddingStart: 10 },
  start: { flexDirection: 'row', alignItems: 'center', paddingStart: 14, paddingEnd: 6, gap: 10 },
  keys: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  centre: { flex: 1, alignItems: 'center', minWidth: 0 },
  field: { width: '100%', maxWidth: 480 },
  command: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 30, paddingHorizontal: 11, borderRadius: keyRadius, borderWidth: 1 },
  ask: { flex: 1, fontSize: 13, lineHeight: 18 },
  clear: { position: 'absolute', end: 2, top: 2 },
  shortcut: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
});
