import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { splitTitle } from '../catalog/cleanTitle.js';
import { selection } from '../components/haptics.js';
import { BeatingFavorite, PressableScale } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, durations, touch } from '../theme/tokens.js';
import { chorusTimes, mayHaveLyrics, playFrom } from './lyricLines.js';
import { useLyrics } from './LyricsView.js';
import { rateText } from './rateText.js';
import { playbackSeconds } from './usePlaybackTime.js';

export const actionSize = 38;
export const actionGap = 8;
export const chipHeight = 32;
const chipIn = FadeIn.duration(durations.base);

/** A round button beside the title: flat and see-through, as the page under it is already in the colours of the cover. */
function RoundAction({ label, onPress, selected, disabled = false, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      scaleTo={.9} hitSlop={(touch.min - actionSize) / 2} style={[ui.action, { backgroundColor: alpha(color.ink, .18) }, disabled && styles.disabled]}>
      {children}
    </PressableScale>
  );
}

/**
 * Options, "do not recommend" and favourite. With the lyrics or the queue open (`open`, a shared value from 0 to 1, and
 * `folded`) the one in the middle leaves its place to the options, so that the small title has room.
 */
export function TrackActions({ track, saved, hidden = false, editable, onSave, onHide, onOptions, open, folded = false }) {
  const { color, reduceMotion } = useFolioTheme();
  const unfolded = useSharedValue(0);
  const progress = open ?? unfolded;
  const step = onHide ? actionSize + actionGap : 0;
  const aside = useAnimatedStyle(() => ({ transform: [{ translateX: step * (reduceMotion ? Math.round(progress.get()) : progress.get()) }] }));
  const leaves = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - 2 * progress.get()) }));
  return (
    <View style={ui.actions}>
      {onOptions ? <Animated.View style={aside}><RoundAction label="Opciones de canción" onPress={() => onOptions(track)}>
        <Ionicons accessible={false} name="ellipsis-vertical" size={18} color={color.ink} />
      </RoundAction></Animated.View> : null}
      {onHide ? <Animated.View pointerEvents={folded ? 'none' : 'auto'} accessibilityElementsHidden={folded} importantForAccessibility={folded ? 'no-hide-descendants' : 'auto'} style={leaves}>
        <RoundAction label={hidden ? 'Volver a recomendar esta canción' : 'No recomendar esta canción'} selected={hidden} disabled={!editable}
          onPress={() => { selection(); onHide(track); }}>
          <Ionicons accessible={false} name={hidden ? 'thumbs-down' : 'thumbs-down-outline'} size={18} color={hidden ? color.accent : color.ink} />
        </RoundAction>
      </Animated.View> : null}
      <RoundAction label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} selected={saved} disabled={!editable} onPress={() => onSave(track)}>
        <BeatingFavorite key={track.id} saved={saved} tint={saved ? color.accent : color.ink} size={18} />
      </RoundAction>
    </View>
  );
}

/** The song and who plays it, under the cover. A long title is written a little smaller before it is cut. */
export function SongTitle({ track, compact, largeText, onOpenCreator }) {
  const { color, styles } = useFolioTheme();
  const { name, note } = splitTitle(track.title);
  const lines = largeText ? undefined : 1;
  const artist = <Text style={[ui.artist, { color: alpha(color.ink, .84) }]} numberOfLines={lines}>{track.artist}</Text>;
  return (
    <>
      <Text accessibilityRole="header" accessibilityLabel={track.title} numberOfLines={lines} adjustsFontSizeToFit={!largeText} minimumFontScale={.8}
        style={[ui.title, compact && ui.titleCompact, { color: color.ink }]}>{name}</Text>
      {note ? <Text numberOfLines={lines} style={[ui.note, { color: color.soft }]}>{note}</Text> : null}
      {track.creatorId ? (
        <Pressable accessibilityRole="button" accessibilityLabel={'Ver artista ' + track.artist} hitSlop={8}
          style={({ pressed }) => [ui.artistLink, pressed && styles.pressed]} onPress={onOpenCreator}>{artist}</Pressable>
      ) : artist}
    </>
  );
}

function SongChip({ label, name, hint, lit = false, opens = false, onPress }) {
  const { color, styles } = useFolioTheme();
  const tint = lit ? color.accent : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} accessibilityHint={hint} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      onPress={() => { selection(); onPress(); }}
      style={({ pressed }) => [ui.chip, { borderColor: alpha(color.ink, .3), backgroundColor: alpha(color.paper, .3) }, pressed && styles.pressed]}>
      <Ionicons accessible={false} name="musical-note" size={13} color={tint} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.chipText, { color: tint }]}>{label}</Text>
      {opens ? <Ionicons accessible={false} name="chevron-forward" size={12} color={tint} /> : null}
    </Pressable>
  );
}

/**
 * Over the title: how the song sounds, and a way straight to its chorus when its timed lyrics tell where it is. The row is
 * as tall without that one, which arrives with the lyrics.
 */
export function SongChips({ audio, onSound }) {
  const { reduceMotion } = useFolioTheme();
  const { track, status, rate = 1 } = audio;
  // The search tells versions of a song apart by how long they are.
  const lyrics = useLyrics(track, audio, mayHaveLyrics(track) && Boolean(track.duration || status.duration > 0));
  const chorus = useMemo(() => chorusTimes(lyrics.data?.lines ?? []), [lyrics.data]);
  const toChorus = () => {
    const now = playbackSeconds(audio);
    playFrom(audio, chorus.find(time => time > now + 1) ?? chorus[0]);
  };
  return (
    <View style={ui.chips}>
      <SongChip label={rate === 1 ? 'Sonido' : `Sonido ${rateText(rate)}`} lit={rate !== 1} opens hint="Velocidad, fundido y volumen" onPress={onSound} />
      {chorus.length ? <Animated.View key={track.id} entering={reduceMotion ? undefined : chipIn}>
        <SongChip label="Estribillo" name="Ir al estribillo" onPress={toChorus} />
      </Animated.View> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: actionGap },
  action: { width: actionSize, height: actionSize, borderRadius: actionSize / 2, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, lineHeight: 29, fontWeight: '700', letterSpacing: -.3, includeFontPadding: false },
  titleCompact: { fontSize: 22, lineHeight: 27 },
  note: { fontSize: 13, lineHeight: 17 },
  artistLink: { alignSelf: 'flex-start' },
  artist: { fontSize: 16, lineHeight: 20, fontWeight: '600', includeFontPadding: false },
  chips: { height: chipHeight, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { height: chipHeight, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: chipHeight / 2, borderWidth: 1 },
  chipText: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
});
