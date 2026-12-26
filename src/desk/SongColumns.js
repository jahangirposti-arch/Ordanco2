import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { nextSort, sortParts } from '../library/playlistView.js';
import { useFolioTheme } from '../theme/appearance.js';
import { lengthColumn, songRow, spacing, touch } from '../theme/tokens.js';
import { keyRadius } from './DeskKey.js';

function Column({ field, label, sort, natural, onSort, end = false }) {
  const { color, styles } = useFolioTheme();
  const { field: current, down } = sortParts(sort);
  const on = current === field;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Ordenar por ${label.toLowerCase()}`} accessibilityState={{ selected: on }} accessibilityHint={on ? (down ? 'De mayor a menor' : 'De menor a mayor') : undefined}
      onPress={() => onSort(nextSort(sort, field, natural))} style={({ pressed }) => [ui.key, end && ui.keyEnd, pressed && styles.pressed]}>
      {on && end ? <Feather accessible={false} name={down ? 'arrow-down' : 'arrow-up'} size={12} color={color.accent} /> : null}
      <Text numberOfLines={1} style={[ui.word, { color: on ? color.accent : color.soft }]}>{label}</Text>
      {on && !end ? <Feather accessible={false} name={down ? 'arrow-down' : 'arrow-up'} size={12} color={color.accent} /> : null}
    </Pressable>
  );
}

/**
 * The names of what the rows of songs say in the width of a computer, over them. Each one puts the songs in its order: once
 * from the first to the last, twice the other way round, and three times as they were (`natural`).
 */
export function SongColumns({ sort, natural, onSort }) {
  const { color } = useFolioTheme();
  const shared = { sort, natural, onSort };
  return (
    <View accessibilityLabel="Ordenar las canciones" style={[ui.head, { borderBottomColor: color.line }]}>
      <View style={ui.words}>
        <View style={ui.names}>
          <Column field="title" label="Título" {...shared} />
          <Text style={[ui.word, { color: color.faint }]}>·</Text>
          <Column field="artist" label="Artista" {...shared} />
        </View>
        <View style={ui.album}><Column field="album" label="Álbum" {...shared} /></View>
        <View style={ui.length}><Column field="duration" label="Duración" end {...shared} /></View>
      </View>
      <View style={ui.buttons} />
    </View>
  );
}

// As the rows are (TrackRow, in MusicRows.js): the cover, the names, the album, how long it is and two buttons.
const ui = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 32, marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm, marginBottom: spacing.xs, borderBottomWidth: 1 },
  words: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingStart: songRow.cover + spacing.md },
  names: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 2, marginStart: -7 },
  album: { flex: .7, minWidth: 0, flexDirection: 'row', marginStart: -7, marginEnd: 7 },
  length: { width: lengthColumn, alignItems: 'flex-end' },
  key: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 7, borderRadius: keyRadius },
  keyEnd: { marginEnd: -7 },
  word: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  buttons: { width: touch.min * 2 },
});
