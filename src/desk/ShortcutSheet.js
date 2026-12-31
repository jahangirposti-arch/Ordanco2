import React from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { shortcutGroups } from '../app/shortcuts.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { DeskSheet } from './DeskSheet.js';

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
  const { width } = useWindowDimensions();
  const two = width >= 820;
  return (
    <DeskSheet title="Atajos de teclado y ratón" width={two ? 860 : 440} onClose={onClose}>
      <ScrollView style={ui.scroll} contentContainerStyle={[ui.groups, two && ui.two]}>
        {columns.map(groups => (
          <View key={groups[0].title} style={[ui.column, two && ui.half]}>{groups.map(group => <Group key={group.title} {...group} />)}</View>
        ))}
      </ScrollView>
    </DeskSheet>
  );
}

const ui = StyleSheet.create({
  scroll: { flexShrink: 1 },
  groups: { paddingHorizontal: 20, paddingBottom: 22, gap: 18 },
  two: { flexDirection: 'row', columnGap: 36 },
  column: { gap: 18 },
  half: { flex: 1, minWidth: 0 },
  title: { fontSize: 12, lineHeight: 16, fontWeight: '700', paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 33, borderBottomWidth: 1 },
  does: { flex: 1, fontSize: 13.5, lineHeight: 18 },
  caps: { flexDirection: 'row', gap: 4 },
  cap: { minWidth: 24, height: 23, paddingHorizontal: 7, borderRadius: 6, borderWidth: 1, borderBottomWidth: 2, alignItems: 'center', justifyContent: 'center' },
  capText: { fontSize: 11.5, lineHeight: 15, fontWeight: '600' },
});
