import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, palettes, spacing } from '../theme/tokens.js';
import { nightThemes } from '../library/listeningLibrary.js';
import { drawnCovers } from './Artwork.js';
import { SegmentedControl } from './Controls.js';
import { selection } from './haptics.js';
import { PressableScale } from './motion.js';

// The road at night.
const cover = drawnCovers[2];

const themes = [
  { id: 'system', label: 'Automático', half: palettes.light },
  { id: 'light', label: 'Claro', face: palettes.light },
  { id: 'dark', label: 'Oscuro', face: palettes.dark },
  { id: 'amoled', label: 'AMOLED', face: palettes.amoled },
  { id: 'silver', label: 'Plata', face: palettes.silver },
];
const nights = nightThemes.map(id => ({ id, label: themes.find(theme => theme.id === id)?.label ?? id }));

/** A page of the app in small, in the colours of a theme. */
function Face({ palette }) {
  return (
    <View style={[ui.face, { backgroundColor: palette.paper }]}>
      <Image accessible={false} source={cover} contentFit="cover" cachePolicy="memory" style={ui.cover} />
      <View style={ui.lines}>
        <View style={[ui.line, { backgroundColor: palette.ink }]} />
        {/* What tells the two black ones apart: the colour of what is chosen. */}
        <View style={[ui.line, ui.played, { backgroundColor: palette.track }]}><View style={[ui.line, ui.accent, { backgroundColor: palette.accent }]} /></View>
      </View>
    </View>
  );
}

/**
 * The themes to choose from, each drawn as it looks: the automatic one, which goes with the system, is half by night and half by day.
 * While it is the one chosen, under them is which of the dark ones its `night` is.
 */
export function ThemeCards({ value, night = 'dark', onChange, onNight, disabled = false }) {
  const { color, styles } = useFolioTheme();
  return <>
    <View accessibilityRole="radiogroup" accessibilityLabel="Tema" style={ui.row}>
      {themes.map(({ id, label, face, half }) => {
        const selected = value === id;
        return (
          <PressableScale key={id} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected, disabled }} disabled={disabled}
            onPress={() => {
              if (selected) return;
              selection();
              onChange(id);
            }} style={[ui.choice, disabled && styles.disabled]}>
            <View style={[ui.card, { borderColor: selected ? color.accent : color.line }]}>
              <Face palette={face ?? palettes[night]} />
              {half ? <View style={ui.half}><View style={ui.whole}><Face palette={half} /></View></View> : null}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} maxFontSizeMultiplier={1.3} style={[styles.muted, ui.label, selected && { color: color.accent, fontWeight: '700' }]}>{label}</Text>
          </PressableScale>
        );
      })}
    </View>
    {value === 'system' ? <View style={ui.night}>
      <Text style={styles.muted}>Claro de día. Cuando el dispositivo se pone oscuro:</Text>
      <SegmentedControl wide items={nights} value={night} onChange={onNight} label="Tema oscuro del modo automático" disabled={disabled} />
    </View> : null}
  </>;
}

const ui = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, maxWidth: 600 },
  choice: { flex: 1, minWidth: 0, gap: spacing.xs },
  card: { aspectRatio: .82, borderWidth: 2, borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden' },
  face: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  cover: { width: '44%', aspectRatio: 1, borderRadius: corner.round },
  lines: { width: '52%', gap: spacing.sm },
  line: { height: 4, borderRadius: 2 },
  played: { overflow: 'hidden' },
  accent: { width: '58%' },
  // The right half of a whole face, so that the two meet in the middle.
  half: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%', overflow: 'hidden' },
  whole: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '200%' },
  // Half of the gap on each side is its own too: the longest name fits whole on a narrow window.
  // A browser does not shrink a text to its place.
  label: { textAlign: 'center', marginHorizontal: -spacing.xs, ...Platform.select({ web: { fontSize: 12, letterSpacing: -.2 }, default: null }) },
  night: { marginTop: spacing.lg, gap: spacing.sm, maxWidth: 600 },
});
