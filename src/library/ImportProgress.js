import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { showAlert } from '../components/AppAlert.js';
import { IconButton, TextButton } from '../components/Controls.js';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, spacing } from '../theme/tokens.js';
import { importStatus } from './useImportJob.js';

/** The import that fills this playlist: how far it is, with a way to pause it, and at the end what it did not find. */
export function ImportProgress({ importer, onMissing }) {
  const { color, styles } = useFolioTheme();
  const { job, pause, resume, dismiss } = importer;
  const done = job.status === 'done';
  const stopped = job.status === 'paused';
  const left = job.songs.length - job.next;
  const leave = () => showAlert('¿Dejar de importar?', `${left === 1 ? 'Falta una canción' : `Faltan ${left} canciones`} por buscar. Las que ya están en la playlist se quedan.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Dejar de importar', style: 'destructive', onPress: dismiss },
  ]);
  return (
    <View style={[ui.card, { backgroundColor: color.wash }]}>
      <View style={ui.row}>
        <Text style={[styles.muted, styles.grow, ui.text]}>{importStatus(job)}</Text>
        {job.missing.length && (done || stopped) ? <TextButton onPress={onMissing} label="Ver las canciones que no se encontraron">Ver</TextButton> : null}
        {done || stopped ? <IconButton icon="x" iconSize={18} size={40} tint={color.soft} label={done ? 'Cerrar el aviso' : 'Dejar de importar'}
          onPress={done ? dismiss : leave} /> : null}
        {/* Last, so that it stays under the finger that pauses. */}
        {done ? null : <IconButton icon={stopped ? 'play' : 'pause'} iconSize={18} size={40} label={stopped ? 'Seguir importando' : 'Pausar la importación'}
          onPress={stopped ? resume : pause} />}
      </View>
      {done ? null : <View style={[ui.track, { backgroundColor: color.line }]}>
        <View style={[ui.fill, { backgroundColor: color.accent, width: `${Math.round(job.next / job.songs.length * 100)}%` }]} />
      </View>}
    </View>
  );
}

const ui = StyleSheet.create({
  card: { borderRadius: corner.lg, borderCurve: 'continuous', paddingStart: spacing.lg, paddingEnd: spacing.sm, paddingVertical: spacing.sm, marginBottom: spacing.md, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  text: { marginTop: 0 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginEnd: spacing.sm, marginBottom: spacing.xs },
  fill: { height: 4, borderRadius: 2 },
});
