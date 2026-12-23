import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Filters, ListGroup, SectionHeader, SettingRow } from '../components/Controls.js';
import { useFolioTheme } from '../theme/appearance.js';
import { rateText } from './rateText.js';
import { playbackRates } from './usePlayback.js';
import { Visualizer, analysable, canAnalyse } from './Visualizer.js';

const rates = playbackRates.map(rate => ({ id: rate, label: rateText(rate) }));
const fades = [{ id: 0, label: 'Sin fundido' }, ...[3, 6, 9, 12].map(seconds => ({ id: seconds, label: `${seconds} s` }))];

/** How what plays sounds: its speed, the normalized volume and the crossfade, with the visualizer where iOS lends the sound. */
export function SoundPage({ audio, crossfade, normalizeVolume, editable, onPreference }) {
  const { styles } = useFolioTheme();
  const { track, rate, canSetRate, setRate, videoMode } = audio;
  const speedNote = canSetRate ? 'El tono de la música no cambia. Al cerrar la app vuelve a 1×.'
    : videoMode ? 'El reproductor de YouTube suena siempre a su velocidad.' : 'Las emisiones en directo suenan siempre a su velocidad.';
  return (
    <>
      {analysable(audio) ? <View style={ui.visualizer}><Visualizer key={track.id} audio={audio} /></View> : null}
      <SectionHeader first title="Velocidad" caption={speedNote} />
      <Filters wrap items={rates} value={rate} onChange={setRate} disabled={!canSetRate} />
      <SectionHeader title="Fundido entre canciones" caption="La canción que acaba baja mientras la siguiente empieza a sonar." />
      <Filters wrap items={fades} value={crossfade} onChange={seconds => onPreference({ crossfade: seconds })} disabled={!editable} />
      <SectionHeader title="Volumen" />
      <ListGroup glass variant="clear">
        <SettingRow icon="sliders" label="Normalizar volumen" detail="Baja las canciones que suenan más fuerte que el resto" toggle={normalizeVolume}
          disabled={!editable} onToggle={value => onPreference({ normalizeVolume: value })} />
      </ListGroup>
      {canAnalyse && track && !analysable(audio) ? <Text style={[styles.muted, ui.note]}>El visualizador aparece con tus archivos y con Audius: iOS no deja analizar el
        sonido de las canciones que llegan por streaming HLS, como las de YouTube.</Text> : null}
      {track ? null : <Text style={styles.muted}>Estos ajustes se aplicarán a la próxima canción.</Text>}
    </>
  );
}

const ui = StyleSheet.create({
  visualizer: { marginBottom: 28 },
  note: { marginTop: 24 },
});
