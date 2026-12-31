import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, useAnimatedStyle } from 'react-native-reanimated';
import { splitTitle } from '../catalog/cleanTitle.js';
import { BeatingFavorite } from '../components/BeatingFavorite.js';
import { FitText } from '../components/FitText.js';
import { selection } from '../components/haptics.js';
import { PressableScale } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, curves, durations, touch } from '../theme/tokens.js';
import { rateText } from './rateText.js';

export const actionSize = 42;
export const actionGap = 8;
export const chipHeight = 32;
const appearing = FadeIn.duration(durations.emphasis).easing(curves.easeOut);

/** A round button beside the title: see-through, as the page under it is already in the colours of the cover. */
function RoundAction({ label, onPress, selected, disabled = false, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      scaleTo={.9} hitSlop={(touch.min - actionSize) / 2} style={[ui.action, { backgroundColor: alpha(color.ink, .1), borderColor: alpha(color.ink, .18) }, disabled && styles.disabled]}>
      {children}
    </PressableScale>
  );
}

/** Options and favourite: the rest of what can be done with a song is in its options. */
export function TrackActions({ track, saved, editable, onSave, onOptions }) {
  const { color } = useFolioTheme();
  return (
    <View style={ui.actions}>
      {onOptions ? <RoundAction label="Opciones de canción" onPress={() => onOptions(track)}>
        <Ionicons accessible={false} name="ellipsis-horizontal" size={20} color={color.ink} />
      </RoundAction> : null}
      <RoundAction label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} selected={saved} disabled={!editable} onPress={() => onSave(track)}>
        <BeatingFavorite key={track.id} saved={saved} tint={saved ? color.accent : color.ink} size={20} />
      </RoundAction>
    </View>
  );
}

/** The song and who plays it, under the cover. A long title is written a little smaller before it is cut. */
export function SongTitle({ track, compact, largeText, onOpenCreator }) {
  const { color, styles } = useFolioTheme();
  const { name, note } = splitTitle(track.title);
  const lines = largeText ? undefined : 1;
  const artist = <Text style={[ui.artist, { color: alpha(color.ink, .8) }]} numberOfLines={lines}>{track.artist}</Text>;
  return (
    <>
      <FitText accessibilityRole="header" accessibilityLabel={track.title} numberOfLines={lines} adjustsFontSizeToFit={!largeText} minimumFontScale={.8}
        style={[ui.title, compact && ui.titleCompact, { color: color.ink }]}>{name}</FitText>
      {note ? <Text numberOfLines={lines} style={[ui.note, { color: color.soft }]}>{note}</Text> : null}
      {track.creatorId ? (
        <Pressable accessibilityRole="button" accessibilityLabel={'Ver artista ' + track.artist} hitSlop={8}
          style={({ pressed }) => [ui.artistLink, pressed && styles.pressed]} onPress={onOpenCreator}>{artist}</Pressable>
      ) : artist}
    </>
  );
}

/** One title of the reel (SongReel): it goes by with its cover, a little less far, and is gone before it reaches the next one. */
function ReelTitle({ song: { track, at, current }, place, ...title }) {
  const { reduceMotion } = useFolioTheme();
  const passing = useAnimatedStyle(() => {
    const away = at - place.get();
    return { opacity: Math.max(0, 1 - Math.abs(away) * 1.8), transform: [{ translateX: `${away * 64}%` }] };
  });
  return (
    <Animated.View pointerEvents={current ? 'auto' : 'none'} accessibilityElementsHidden={!current} importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
      style={[current ? null : ui.beside, passing]}>
      <Animated.View entering={reduceMotion ? undefined : appearing} style={ui.titleText}><SongTitle track={track} {...title} /></Animated.View>
    </Animated.View>
  );
}

/** The title of the song that plays, with those of the songs beside it out of sight on each side. */
export function SongTitles({ reel: { songs, place }, ...title }) {
  return songs.map(song => <ReelTitle key={song.key} song={song} place={place} {...title} />);
}

/** Over the title: how the song sounds, and the way to change it. */
export function SoundChip({ audio, onPress }) {
  const { color, styles } = useFolioTheme();
  const { rate = 1 } = audio;
  const tint = rate === 1 ? color.ink : color.accent;
  const label = rate === 1 ? 'Sonido' : `Sonido ${rateText(rate)}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Velocidad, fundido y volumen" hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      onPress={() => { selection(); onPress(); }}
      style={({ pressed }) => [ui.chip, { borderColor: alpha(color.ink, .3), backgroundColor: alpha(color.paper, .3) }, pressed && styles.pressed]}>
      <Ionicons accessible={false} name="musical-note" size={13} color={tint} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.chipText, { color: tint }]}>{label}</Text>
      <Ionicons accessible={false} name="chevron-forward" size={12} color={tint} />
    </Pressable>
  );
}

const ui = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: actionGap },
  action: { width: actionSize, height: actionSize, borderRadius: actionSize / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, lineHeight: 29, fontWeight: '700', letterSpacing: -.3, includeFontPadding: false },
  titleCompact: { fontSize: 22, lineHeight: 27 },
  titleText: { gap: 2 },
  beside: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  note: { fontSize: 13, lineHeight: 17 },
  artistLink: { alignSelf: 'flex-start' },
  artist: { fontSize: 16, lineHeight: 20, fontWeight: '500', includeFontPadding: false },
  chip: { height: chipHeight, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: chipHeight / 2, borderWidth: 1 },
  chipText: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
});
