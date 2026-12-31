import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { remoteCatalogId } from '../catalog/remoteCatalog.js';
import { ActionButton, BackButton, EmptyState, SectionHeader } from '../components/Controls.js';
import { historyByDay, listeningTime } from '../library/historyDays.js';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, spacing } from '../theme/tokens.js';

// Days shown at first, and added by "Mostrar días anteriores".
const page = 14;
// Each day's bar grows from the left when it first appears.
const grows = {
  animationName: { from: { transform: [{ scaleX: 0 }] }, to: { transform: [{ scaleX: 1 }] } },
  animationDuration: durations.grow, animationTimingFunction: 'ease-out',
};

/** How much of the busiest day shown this one's listening was, as a bar. */
function DayBar({ seconds, most }) {
  const { color, reduceMotion } = useFolioTheme();
  if (!seconds || !most) return null;
  const share = Math.max(.03, seconds / most);
  return (
    <View accessible={false} style={[ui.track, { backgroundColor: color.wash }]}>
      <Animated.View style={[ui.fill, { width: `${share * 100}%`, backgroundColor: color.accent }, !reduceMotion && grows]} />
    </View>
  );
}

/** "Historial": what was heard, day by day, with the listening time of each day. */
export function HistoryScreen({ library, tracksById, nav, onBack }) {
  const { styles } = useFolioTheme();
  const [shown, setShown] = useState(page);
  const days = useMemo(() => historyByDay(library.history, library.listeningDays).map(day => ({
    ...day,
    tracks: day.entries.map(entry => tracksById.get(entry.track.id) ?? entry.track).filter(track => track.title && remoteCatalogId(track.id) !== 'retired'),
  })).filter(day => day.tracks.length), [library.history, library.listeningDays, tracksById]);
  const all = useMemo(() => days.flatMap(day => day.tracks), [days]);
  const most = Math.max(0, ...days.slice(0, shown).map(day => day.seconds));
  return (
    <>
      <BackButton onPress={onBack} label="Perfil" />
      <Text accessibilityRole="header" style={styles.title}>Historial</Text>
      <Text style={styles.muted}>Cada canción aparece el último día que la escuchaste.</Text>
      {days.slice(0, shown).map(day => {
        const songs = `${day.tracks.length} ${day.tracks.length === 1 ? 'canción' : 'canciones'}`;
        return (
          <View key={day.key}>
            <SectionHeader title={day.title} caption={day.seconds ? `${listeningTime(day.seconds)} de música · ${songs}` : songs} />
            <DayBar seconds={day.seconds} most={most} />
            {nav.renderTracks(day.tracks, all)}
          </View>
        );
      })}
      {days.length > shown ? <View style={styles.spaceAbove}>
        <ActionButton icon="chevron-down" onPress={() => setShown(value => value + page)}>Mostrar días anteriores</ActionButton>
      </View> : null}
      {!days.length ? (
        <EmptyState icon="clock" title="Aún no hay historial"
          text={library.preferences.historyEnabled ? 'Lo que escuches aparecerá aquí, por días.' : 'Está desactivado en Ajustes › Privacidad.'}>
          {library.preferences.historyEnabled ? null : <ActionButton icon="settings" strong onPress={() => nav.openSettings('privacy')}>Abrir Privacidad</ActionButton>}
        </EmptyState>
      ) : null}
    </>
  );
}

const ui = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: spacing.xs, marginBottom: spacing.sm },
  fill: { height: 6, borderRadius: 3, transformOrigin: 'left center' },
});
