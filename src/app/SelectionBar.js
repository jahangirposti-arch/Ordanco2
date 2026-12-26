import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { IconButton, TextButton } from '../components/Controls.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { keyRadius, spacing } from '../theme/tokens.js';

export const selectionBarHeight = 56;

/**
 * What can be done with the songs being chosen. `onAll` chooses the whole list and `onRemove` takes them out of it,
 * where there is one to speak of. On a computer they can also be played, as a click there chooses them.
 */
export function SelectionBar({ count, editable, onAll, onPlay, onQueue, onSave, onAdd, onRemove, removeLabel, onClose }) {
  const { color, styles } = useFolioTheme();
  const none = !count;
  return (
    <GlassSurface radius={keyRadius(selectionBarHeight)} prominent style={ui.bar}>
      <IconButton icon="x" label="Dejar de seleccionar" onPress={onClose} />
      <Text accessibilityLiveRegion="polite" style={[styles.trackTitle, styles.grow]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {none ? '0 elegidas' : count === 1 ? '1 elegida' : `${count} elegidas`}
      </Text>
      {onAll ? <TextButton onPress={onAll} label="Seleccionar todas">Todas</TextButton> : null}
      {onPlay ? <IconButton icon="play" iconSize={20} size={40} label="Reproducir las elegidas" disabled={none} onPress={onPlay} /> : null}
      <IconButton icon="list" iconSize={20} size={40} label="Añadir a la cola" disabled={none} onPress={onQueue} />
      {onSave ? <IconButton icon="heart" iconSize={20} size={40} label="Añadir a favoritos" disabled={none || !editable} onPress={onSave} /> : null}
      <IconButton icon="plus-circle" iconSize={20} size={40} label="Añadir a una playlist" disabled={none || !editable} onPress={onAdd} />
      {onRemove ? <IconButton icon="trash-2" iconSize={20} size={40} tint={color.danger} label={removeLabel} disabled={none || !editable} onPress={onRemove} /> : null}
    </GlassSurface>
  );
}

const ui = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', height: selectionBarHeight, paddingStart: spacing.xs, paddingEnd: spacing.sm, gap: 2, alignSelf: 'center', width: '100%', maxWidth: 560 },
});
