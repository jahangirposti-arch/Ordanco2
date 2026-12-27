import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { brandMark } from '../app/brandAssets.js';
import { appName } from '../app/branding.js';
import { pictureSource } from '../components/Artwork.js';
import { useFolioTheme } from '../theme/appearance.js';
import { fonts } from '../theme/tokens.js';
import { fitting, minutes, minutesWord } from './recapFigures.js';

/** The size of the picture: what a post and a chat show whole. */
export const posterSize = Object.freeze({ width: 1080, height: 1350 });
// It is drawn at any size, in the measures of one this wide.
const drawn = 360;
// A phone cuts what goes over the line of a text.
const figureLine = Platform.OS === 'web' ? 1 : 1.08;

/** Text of the picture: the size of the letters of the phone does not change what is sent. */
const Print = props => <Text allowFontScaling={false} {...props} />;

function Ranking({ title, names, unit, share = 1 }) {
  const { color } = useFolioTheme();
  return (
    <View style={[ui.ranking, { flex: share }]}>
      <Print style={[ui.kicker, { color: color.soft, fontSize: 8.5 * unit, lineHeight: 13 * unit, letterSpacing: unit, marginBottom: 4 * unit }]}>{title}</Print>
      {names.map((name, position) => (
        <View key={position} style={[ui.row, { gap: 6 * unit }]}>
          <Print style={[ui.italic, { color: color.accent, fontSize: 15 * unit, lineHeight: 21 * unit, width: 11 * unit }]}>{position + 1}</Print>
          <Print numberOfLines={1} style={[ui.name, { color: color.ink, fontSize: 12 * unit, lineHeight: 21 * unit }]}>{name}</Print>
        </View>
      ))}
    </View>
  );
}

/** The year in one picture, to be sent: its music, its artists and its songs, in the colours of the cover of the first one. */
export function RecapPoster({ posterRef, width, year, name, seconds, artists, songs, onReady }) {
  const { color } = useFolioTheme();
  const unit = width / drawn;
  const said = minutes(seconds);
  const words = 106;
  const figure = fitting(said, { width: words * unit, most: 82 * unit, least: 26 * unit, lines: 1 });
  return (
    <View ref={posterRef} collapsable={false} style={[ui.poster, { width, height: Math.round(width * posterSize.height / posterSize.width), padding: 24 * unit, backgroundColor: color.paper }]}>
      <LinearGradient colors={[color.action ?? color.elevated, color.paper]} start={{ x: .1, y: 0 }} end={{ x: .7, y: .9 }} style={StyleSheet.absoluteFill} />
      <Print style={[ui.kicker, { color: color.soft, fontSize: 9 * unit, lineHeight: 13 * unit, letterSpacing: 1.1 * unit }]}>{name ? `La música de ${name}` : 'Mi año en música'}</Print>
      <Print style={[ui.title, { color: color.ink, fontSize: 50 * unit, lineHeight: 54 * unit, letterSpacing: -unit }]}>Mi {year}</Print>
      <View style={[ui.row, ui.foot, { gap: 16 * unit, marginTop: 12 * unit }]}>
        {/* React Native's own image: the one of the app fades in, and could be caught halfway. */}
        {songs[0] ? <Image source={pictureSource(songs[0], 600)} onLoadEnd={onReady} fadeDuration={0} style={{ width: 188 * unit, height: 188 * unit, borderRadius: 12 * unit }} /> : null}
        <View style={ui.ranking}>
          <Print numberOfLines={Platform.OS === 'web' ? undefined : 1} style={[ui.italic, { color: color.ink, fontSize: figure, lineHeight: figure * figureLine }]}>{said}</Print>
          <Print style={[ui.words, { color: color.soft, fontSize: 12.5 * unit, lineHeight: 17 * unit, marginTop: 4 * unit }]}>{minutesWord(seconds)} de música</Print>
        </View>
      </View>
      {/* The name of a song is longer than that of who sings it. */}
      <View style={[ui.row, ui.lists, { gap: 14 * unit }]}>
        {artists.length ? <Ranking title="Artistas" names={artists.map(artist => artist.name)} unit={unit} /> : null}
        {songs.length ? <Ranking title="Canciones" names={songs.map(song => song.title)} unit={unit} share={1.4} /> : null}
      </View>
      <View style={[ui.brand, { right: 24 * unit, top: 22 * unit, gap: 5 * unit }]}>
        <Image source={brandMark} tintColor={color.ink} resizeMode="contain" style={{ width: 14 * unit, height: 14 * unit }} />
        <Print style={[ui.name, ui.brandName, { color: color.ink, fontSize: 11 * unit, lineHeight: 15 * unit }]}>{appName}</Print>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  poster: { overflow: 'hidden' },
  kicker: { fontFamily: fonts.mono, textTransform: 'uppercase', fontWeight: 'normal' },
  title: { fontFamily: fonts.display, fontWeight: 'normal' },
  italic: { fontFamily: fonts.displayItalic, fontWeight: 'normal' },
  row: { flexDirection: 'row' },
  foot: { alignItems: 'flex-end' },
  lists: { marginTop: 'auto' },
  ranking: { flex: 1, minWidth: 0 },
  name: { flex: 1, minWidth: 0, fontWeight: '600' },
  words: { fontWeight: '500' },
  brand: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  brandName: { flex: undefined, fontWeight: '700' },
});
