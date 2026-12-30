import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { usePlayButton } from '../playback/nowPlaying.js';
import { GlassGroup, GlassPressable } from '../theme/appearance.js';
import { useFolioTheme } from '../theme/context.js';
import { buttonSize, keyRadius, spacing } from '../theme/tokens.js';
import { usePane } from './ImmersivePage.js';
import { usePlayTone } from './playTone.js';

const actionSize = buttonSize.action;
// The least that Reproducir takes, for text of the usual size and as far as its own grows.
const playWidth = 148;
const largestText = 1.6;

/** One of the round buttons of a page: glass, with its glyph in the accent while it is on. */
export function PageAction({ icon, label, hint, onPress, selected, disabled = false }) {
  const { color } = useFolioTheme();
  const pane = usePane();
  return (
    <GlassPressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ selected, disabled }} disabled={disabled}
      onPress={onPress} radius={keyRadius(actionSize)} tintColor={pane} style={ui.action}>
      <Ionicons accessible={false} name={icon} size={Math.round(actionSize * (selected ? .52 : .48))} color={selected ? color.accent : color.ink} />
    </GlassPressable>
  );
}

/**
 * What a playlist, an album, a mix or an artist can do with its songs, in one row: Reproducir, wide and in the colour of the picture, which becomes
 * Pausar while its songs sound, and then Aleatorio and the page's own buttons (`children`) as round glass. With very large
 * text it takes a row of its own. `plain` keeps it short in the header of a wide screen: at its start
 * or in the middle. `picture` says which one it is where the page is not in its colours.
 * @param {{ of: string, tracks: any[], nav: any, plain?: 'start' | 'center', picture?: { urls: string[], fallback?: string }, children?: React.ReactNode }} props
 */
export function PageActions({ of, tracks, nav, plain, picture, children }) {
  const { color, styles } = useFolioTheme();
  const { fontScale } = useWindowDimensions();
  const tone = usePlayTone(picture);
  const none = !tracks.length;
  const { playing, onPress } = usePlayButton(tracks, () => nav.play(tracks[0], tracks));
  return (
    <GlassGroup spacing={spacing.sm} style={[ui.row, plain && ui.plain, plain && { alignSelf: plain === 'start' ? 'flex-start' : 'center' }]}>
      <GlassPressable accessibilityRole="button" accessibilityLabel={playing ? 'Pausar' : `Reproducir ${of}`} accessibilityState={{ disabled: none }} disabled={none}
        onPress={onPress} radius={keyRadius(actionSize)} tintColor={tone} style={[ui.play, { flexBasis: playWidth * Math.min(largestText, Math.max(1, fontScale)) }]} contentStyle={ui.playContent}>
        <Ionicons accessible={false} name={playing ? 'pause' : 'play'} size={20} color={color.paper} />
        <Text style={[styles.primaryActionText, ui.playText]} numberOfLines={1} maxFontSizeMultiplier={largestText}>{playing ? 'Pausar' : 'Reproducir'}</Text>
      </GlassPressable>
      <View style={ui.round}>
        <PageAction icon="shuffle" label={`Reproducir ${of} en orden aleatorio`} disabled={none} onPress={() => nav.shufflePlay(tracks)} />
        {children}
      </View>
    </GlassGroup>
  );
}

/** Aleatorio inteligente: these songs in any order, with others like them in between. */
export function SmartShuffle({ tracks, nav }) {
  return <PageAction icon="flash-outline" label="Aleatorio inteligente" hint="Tus canciones con recomendaciones parecidas" disabled={!tracks.length}
    onPress={() => nav.smartShuffle(tracks)} />;
}

const ui = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch', marginTop: spacing.xs },
  plain: { width: '100%', maxWidth: 400 },
  round: { flexDirection: 'row', gap: spacing.sm },
  action: { width: actionSize, height: actionSize },
  play: { flexGrow: 1, minHeight: actionSize },
  playContent: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  playText: { flexShrink: 1, fontSize: 16 },
});
