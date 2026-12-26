import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { shortcutGroups } from '../app/shortcuts.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, elevation } from '../theme/tokens.js';
import { DeskKey } from './DeskKey.js';

/** A combination as it looks on the keyboard: one cap for each key. */
export function Keycaps({ keys }) {
  const { color } = useFolioTheme();
  return (
    <View accessible accessibilityLabel={keys} style={ui.caps}>
      {keys.split(' + ').map(cap => (
        <View key={cap} style={[ui.cap, { backgroundColor: alpha(color.ink, .07), borderColor: color.lineStrong }]}><Text style={[ui.capText, { color: color.ink }]}>{cap}</Text></View>
      ))}
    </View>
  );
}

function Group({ title, list }) {
  const { color } = useFolioTheme();
  return (
    <View>
      <Text accessibilityRole="header" style={[ui.title, { color: color.soft }]}>{title}</Text>
      {list.map(({ keys, does }) => (
        <View key={keys} style={[ui.row, { borderBottomColor: color.line }]}>
          <Text style={[ui.does, { color: color.ink }]}>{does}</Text>
          <Keycaps keys={keys} />
        </View>
      ))}
    </View>
  );
}

// The two columns, of about the same height.
const columns = [['Música', 'Canciones'], ['Ventana', 'Biblioteca']].map(titles => shortcutGroups.filter(({ title }) => titles.includes(title)));

/** All the keys of the app, by what they are for (F1). */
export function ShortcutSheet({ onClose }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const two = width >= 820;
  return (
    <Modal transparent visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" tabIndex={-1} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }]} />
      <View pointerEvents="box-none" style={ui.place}>
        <View style={[ui.card, elevation(2, color), { width: Math.min(two ? 860 : 440, width - 32), maxHeight: height - 72, backgroundColor: color.elevated, borderColor: color.lineStrong }]}>
          <View style={ui.head}>
            <Text accessibilityRole="header" style={[styles.grow, ui.heading, { color: color.ink }]}>Atajos de teclado y ratón</Text>
            <DeskKey icon="x" iconSize={18} size={32} label="Cerrar" onPress={onClose} />
          </View>
          <ScrollView style={ui.scroll} contentContainerStyle={[ui.groups, two && ui.two]}>
            {columns.map(groups => (
              <View key={groups[0].title} style={[ui.column, two && ui.half]}>{groups.map(group => <Group key={group.title} {...group} />)}</View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const ui = StyleSheet.create({
  place: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: 22, paddingEnd: 12, paddingTop: 14, paddingBottom: 6 },
  scroll: { flexShrink: 1 },
  groups: { paddingHorizontal: 22, paddingBottom: 22, gap: 18 },
  two: { flexDirection: 'row', columnGap: 36 },
  column: { gap: 18 },
  half: { flex: 1, minWidth: 0 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  title: { fontSize: 12, lineHeight: 16, fontWeight: '700', paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 33, borderBottomWidth: 1 },
  does: { flex: 1, fontSize: 13.5, lineHeight: 18 },
  caps: { flexDirection: 'row', gap: 4 },
  cap: { minWidth: 24, height: 23, paddingHorizontal: 7, borderRadius: 6, borderWidth: 1, borderBottomWidth: 2, alignItems: 'center', justifyContent: 'center' },
  capText: { fontSize: 11.5, lineHeight: 15, fontWeight: '600' },
});
