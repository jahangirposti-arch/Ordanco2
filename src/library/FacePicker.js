import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip } from '../components/Controls.js';
import { selection } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, spacing, type } from '../theme/tokens.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { coverFontGroups } from './coverDesign.js';
import { faceStyle } from './coverFaces.js';
import { titleSize } from './coverShapes.js';
import { useCoverFont } from './useCoverFont.js';

const faceWidth = 76;

/** A part of a form, with its title and what is chosen in it. */
export function Section({ title, value, children }) {
  const { styles } = useFolioTheme();
  return (
    <View style={ui.section}>
      <Text style={styles.overline}>{title}{value ? <Text style={ui.value}>{`  ${value}`}</Text> : null}</Text>
      {children}
    </View>
  );
}

/** A row that goes off to the side, to the edges of the sheet. */
export function Choices({ children }) {
  const edge = useShelfEdge();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={edge.style} contentContainerStyle={[ui.row, edge.content]}>{children}</ScrollView>;
}

/** A type face to choose, written in itself. Those that come in a file are read as their place comes into sight. */
function FaceChoice({ id, label, selected, onChoose }) {
  const { color, styles } = useFolioTheme();
  const { font, ready } = useCoverFont(id);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Letra: ${label}`} accessibilityState={{ selected }}
      onPress={() => { if (!selected) selection(); onChoose(id); }} style={({ pressed }) => [ui.face, pressed && styles.pressed]}>
      <View style={[ui.tile, { backgroundColor: selected ? color.ink : alpha(color.ink, .08) }]}>
        {ready ? <Text accessible={false} allowFontScaling={false} style={[faceStyle(font, titleSize('Aa', font, 56, 1, 29)), { color: selected ? color.paper : color.ink }]}>Aa</Text> : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[ui.name, { color: selected ? color.ink : color.soft }]}>{label}</Text>
    </Pressable>
  );
}

const faceId = face => face.id;
const nothing = [];

/** The type faces, by what they look like: first the kind and then the ones of that kind. What needs no kind to be chosen goes `before` them. */
export function FacePicker({ faces, chosen, onChoose, before = nothing }) {
  const edge = useShelfEdge();
  const own = faces.find(face => face.id === chosen)?.group ?? null;
  const [seen, setSeen] = useState({ group: own, chosen });
  // One that comes by chance brings its kind with it.
  const group = seen.chosen === chosen ? seen.group : own;
  const shown = useMemo(() => faces.filter(face => face.group === group), [faces, group]);
  const groups = useMemo(() => coverFontGroups.filter(({ id }) => faces.some(face => face.group === id)), [faces]);
  const first = Math.max(0, shown.findIndex(face => face.id === chosen));
  const choose = (id, kind) => { setSeen({ group: kind, chosen: id }); onChoose(id); };
  return <>
    <Choices>
      {before.map(({ id, label }) => <Chip key={label} label={label} selected={!group && chosen === id} accessibilityLabel={`Letra: ${label}`} onPress={() => choose(id, null)} />)}
      {groups.map(({ id, label }) => <Chip key={id} label={label} selected={group === id} accessibilityLabel={`Tipo de letra: ${label}`} onPress={() => setSeen({ group: id, chosen })} />)}
    </Choices>
    {group ? <FlatList key={group} horizontal data={shown} keyExtractor={faceId} extraData={chosen} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      style={edge.style} contentContainerStyle={[ui.row, edge.content]} initialNumToRender={6} windowSize={3} initialScrollIndex={first > 3 ? first - 1 : 0}
      getItemLayout={(_, index) => ({ length: faceWidth + spacing.sm, offset: (faceWidth + spacing.sm) * index, index })}
      renderItem={({ item }) => <FaceChoice id={item.id} label={item.label} selected={chosen === item.id} onChoose={font => choose(font, group)} />} /> : null}
  </>;
}

const ui = StyleSheet.create({
  section: { gap: spacing.sm },
  row: { gap: spacing.sm, paddingVertical: 2 },
  value: { fontWeight: '400' },
  face: { width: faceWidth, gap: spacing.xs },
  tile: { height: 56, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name: { ...type.caption, textAlign: 'center' },
});
