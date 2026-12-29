import React, { useMemo, useState } from 'react';
import { FlatList, PixelRatio, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { corner, fonts, spacing, type } from '../theme/tokens.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { longPress } from './longPress.js';
import { PressableScale } from './motion.js';
import { pictureAt } from './pictureAt.js';
import { phoneWall } from './wallShape.js';

export const wallGap = spacing.sm;
// What the name is written over.
export const shade = ['rgba(4, 14, 14, 0)', 'rgba(4, 14, 14, .18)', 'rgba(4, 14, 14, .78)'];

/**
 * The picture of an artist cut to its place, around the face; or their initial, clear of the `foot` where something is written.
 * `initialStyle` is for a place that is not seen whole.
 */
export function Portrait({ artist, width, height, foot = 0, initialStyle = undefined }) {
  const { color, reduceMotion } = useFolioTheme();
  const urls = useMemo(() => pictureAt(artist, width, height, PixelRatio.get()), [artist, height, width]);
  const [failed, setFailed] = useState(0);
  const uri = urls[failed];
  if (uri) return <Image accessible={false} source={{ uri }} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" recyclingKey={uri} transition={reduceMotion ? 0 : 200}
    onError={() => setFailed(current => (current === failed ? current + 1 : current))} style={StyleSheet.absoluteFill} />;
  return (
    <LinearGradient colors={/** @type {[string, string, string]} */ (color.sea)} start={{ x: .15, y: .1 }} end={{ x: .9, y: 1 }} style={[StyleSheet.absoluteFill, ui.empty, { paddingBottom: foot }]}>
      <Text allowFontScaling={false} style={[ui.initial, { color: color.seaInk, fontSize: initialSize(width, height, foot), lineHeight: Math.round(initialSize(width, height, foot) * 1.2) }, initialStyle]}>{Array.from(artist.name)[0]?.toUpperCase()}</Text>
    </LinearGradient>
  );
}

/** How large the initial is, in the room there is over the `foot`. */
export const initialSize = (width, height, foot = 0) => Math.round(Math.min(width * .5, (height - foot) * .62));
// What the words at the foot of a portrait take: a name in two lines, and the time.
export const wordsRoom = 62;

/** Their place, their name and the time heard, at the foot of a portrait. `lead` is the first of them all. */
export function ArtistWords({ name, rank, time, lead = false, style = undefined }) {
  return (
    <View pointerEvents="none" style={[ui.words, lead && ui.leadWords, style]}>
      <Text maxFontSizeMultiplier={1.1} style={[ui.rank, lead && ui.leadRank]}>{rank}</Text>
      <View style={ui.told}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[ui.name, lead && ui.leadName]}>{name}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={ui.time}>{time}</Text>
      </View>
    </View>
  );
}

/** One of the artists: their portrait, with the words at its foot. */
export const ArtistTile = React.memo(function ArtistTile({ artist, rank, width, height, lead = false, time, onArtist, onMenu }) {
  const { color } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Número ${rank}: ${artist.name}, ${time}`} onPress={() => onArtist(artist)}
      {...longPress(artist.unlisted ? undefined : () => onMenu(artist))} style={[ui.tile, { width, height, backgroundColor: color.dark }]}>
      <Portrait artist={artist} width={width} height={height} foot={wordsRoom} />
      <LinearGradient pointerEvents="none" colors={shade} locations={[0, .42, 1]} style={[ui.shade, { height: Math.min(height, lead ? 190 : 118) }]} />
      <ArtistWords name={artist.name} rank={rank} time={time} lead={lead} />
    </PressableScale>
  );
});

/** On a phone: the first artist with the next two beside it, and the others in a shelf under them. */
export function PhoneWall({ artists, layout, tile }) {
  const edge = useShelfEdge();
  const { first, height, side, half } = phoneWall(layout.contentWidth, wallGap);
  const rest = artists.slice(3);
  const small = Math.max(108, Math.round(layout.contentWidth * .31));
  return (
    <View style={ui.rows}>
      <View style={ui.row}>
        {tile(artists[0], 0, artists.length > 1 ? first : layout.contentWidth, height, true)}
        {artists.length > 1 ? <View style={ui.rows}>
          {tile(artists[1], 1, side, artists.length > 2 ? half : height)}
          {artists.length > 2 ? tile(artists[2], 2, side, half) : null}
        </View> : null}
      </View>
      {rest.length ? <FlatList horizontal data={rest} keyExtractor={artist => artist.key} showsHorizontalScrollIndicator={false} style={edge.style} contentContainerStyle={[ui.row, edge.content]}
        initialNumToRender={4} windowSize={3} renderItem={({ item, index }) => tile(item, 3 + index, small, Math.round(small * 1.24))} /> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  rows: { gap: wallGap },
  row: { flexDirection: 'row', gap: wallGap },
  tile: { borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden', justifyContent: 'flex-end' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  empty: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.displayItalic, fontWeight: 'normal' },
  words: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, padding: spacing.md, paddingBottom: spacing.sm + 2 },
  leadWords: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.md },
  told: { flex: 1, minWidth: 0 },
  rank: { fontFamily: fonts.displayItalic, fontWeight: 'normal', fontSize: 30, lineHeight: 34, color: heroColor.text, marginBottom: -1 },
  leadRank: { fontSize: 84, lineHeight: 84, marginBottom: -12 },
  name: { ...type.subhead, lineHeight: 17, fontWeight: '600', color: heroColor.text },
  leadName: { ...type.title2, color: heroColor.text },
  time: { ...type.caption, color: 'rgba(255, 255, 255, .82)' },
});
