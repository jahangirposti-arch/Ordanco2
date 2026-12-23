import React, { useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork, artworkSource, CreatorAvatar } from '../components/Artwork.js';
import { ActionButton } from '../components/Controls.js';
import { recapTotals } from '../library/listeningStats.js';
import { useFolioTheme } from '../theme/appearance.js';
import { modalOrientations } from '../theme/layout.js';
import { OnDark } from '../theme/OnDark.js';
import { heroColor } from '../theme/styles.js';
import { fonts, spacing, type } from '../theme/tokens.js';

const numberFormat = new Intl.NumberFormat('es');
const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const monthFormat = new Intl.DateTimeFormat('es', { month: 'long' });

function minutes(seconds) {
  return numberFormat.format(Math.floor(seconds / 60));
}

/** "1 minuto", "2 minutos". */
function minutesWord(seconds) {
  return Math.floor(seconds / 60) === 1 ? 'minuto' : 'minutos';
}

/**
 * A slide over the blurred image of its subject, with the text set large in the display face. Its content is centred
 * on the page under the progress bar, and scrolls when large text does not fit.
 */
function Slide({ width, image, padding, shown, onPress, children }) {
  const { reduceMotion } = useFolioTheme();
  const { marginTop, ...inside } = padding;
  return (
    <View style={[ui.slide, { width }]} accessibilityElementsHidden={!shown} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}>
      {image ? <Image accessible={false} source={image} contentFit="cover" blurRadius={Platform.OS === 'ios' ? 70 : 24}
        transition={reduceMotion ? 0 : 400} style={ui.backdrop} /> : null}
      <LinearGradient pointerEvents="none" colors={[heroColor.background + '99', heroColor.background + 'CC', heroColor.background + 'F2']} style={StyleSheet.absoluteFill} />
      <ScrollView alwaysBounceVertical={false} showsVerticalScrollIndicator={false} style={{ marginTop }} contentContainerStyle={ui.fill}>
        <Pressable accessible={false} onPress={onPress} style={[ui.fill, ui.middle, inside]}>
          <View style={ui.content}>{children}</View>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const Big = ({ children, style, lines = 2 }) => <Text style={[ui.big, style]} adjustsFontSizeToFit numberOfLines={lines}>{children}</Text>;
const Line = ({ children, style }) => <Text style={[ui.line, style]}>{children}</Text>;
const Kicker = ({ children }) => <Text accessibilityRole="header" style={ui.kicker}>{children}</Text>;

/** A picture between its label and its words, or beside them on a phone on its side. */
function Pictured({ label, picture, lying, children }) {
  if (!lying) return <><Kicker>{label}</Kicker><View style={ui.picture}>{picture}</View>{children}</>;
  return <View style={ui.beside}>{picture}<View style={[ui.grow, ui.stack]}><Kicker>{label}</Kicker>{children}</View></View>;
}

/** The first five, numbered, with their pictures; in two columns on a phone on its side. */
function TopFive({ entries, picture, lying }) {
  const rows = entries.slice(0, 5).map((entry, position) => (
    <View key={entry.key ?? entry.id} accessible style={ui.rankRow}>
      <Text style={ui.rank}>{position + 1}</Text>
      {picture(entry)}
      <View style={ui.grow}>
        <Text style={ui.line} numberOfLines={1}>{entry.title ?? entry.name}</Text>
        {entry.title ? <Text style={[ui.line, ui.dim, ui.small]} numberOfLines={1}>{entry.artist}</Text> : null}
      </View>
    </View>
  ));
  if (!lying || rows.length < 4) return rows;
  return <View style={ui.columns}><View style={[ui.grow, ui.stack]}>{rows.slice(0, 3)}</View><View style={[ui.grow, ui.stack]}>{rows.slice(3)}</View></View>;
}

/**
 * "Tu resumen", as Spotify Wrapped and Apple Music Replay: full-screen slides of the listener's year, swiped or
 * tapped through (the left third goes back), with the stories progress bar at the top. Dark in every theme.
 */
export function ListeningRecap({ visible, onClose, ...recap }) {
  return (
    <Modal visible={visible} animationType="fade" supportedOrientations={modalOrientations} backdropColor={heroColor.background}
      onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <StatusBar barStyle="light-content" />
      <SafeAreaProvider><OnDark><Slides {...recap} onClose={onClose} /></OnDark></SafeAreaProvider>
    </Modal>
  );
}

function Slides({ onClose, name, summary, days, topArtists, topTracks, topGenre, now, lying, onPlay, onShare }) {
  const { reduceMotion } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef(null);
  const [index, setIndex] = useState(0);
  const totals = useMemo(() => recapTotals(days, now), [days, now]);
  const artist = topArtists[0];
  const song = topTracks[0];
  const artistImage = artist ? artworkSource({ ...artist, artworkUrls: artist.artworkUrls ?? [artist.artworkUrl].filter(Boolean) }, 300) : null;
  const songImage = song ? artworkSource(song, 300) : null;
  // Under the progress bar and its close button; a phone on its side has no height to spare for the button.
  const top = insets.top + (lying ? spacing.xl : spacing.xxxl + spacing.xs);
  const padding = {
    marginTop: top, paddingBottom: lying ? insets.bottom + spacing.md : top,
    paddingLeft: insets.left + spacing.xl, paddingRight: insets.right + spacing.xl,
  };
  const pictureSize = (portrait, share) => lying ? Math.min(200, height / 2) : Math.min(portrait, width * share);

  const slides = [
    { key: 'intro', image: songImage, body: <>
      <Kicker>Tu resumen de Ondarco</Kicker>
      <Big>{name ? `${name}, tu ${totals.year}` : `Tu ${totals.year}`} en música</Big>
      <Line>Lo que más has escuchado, desde que usas la app. Desliza o toca para avanzar.</Line>
    </> },
    { key: 'minutes', image: songImage, body: <>
      <Kicker>{!totals.yearSeconds ? 'Has escuchado' : totals.current ? 'Este año has escuchado' : `En ${totals.year} has escuchado`}</Kicker>
      <Big style={ui.huge} lines={1}>{minutes(totals.yearSeconds || summary.seconds)}</Big>
      <Line>{minutesWord(totals.yearSeconds || summary.seconds)} de música, en {numberFormat.format(totals.yearPlays || summary.plays)} {(totals.yearPlays || summary.plays) === 1 ? 'reproducción' : 'reproducciones'}.</Line>
      {totals.monthSeconds && totals.monthSeconds < totals.yearSeconds ? <Line style={ui.dim}>{minutes(totals.monthSeconds)} de ellos en {monthFormat.format(now)}.</Line> : null}
    </> },
    artist ? { key: 'artist', image: artistImage, body: (
      <Pictured label="Tu artista número 1" lying={lying} picture={<CreatorAvatar creator={artist} size={pictureSize(220, .55)} />}>
        <Big>{artist.name}</Big>
        <Line>{minutes(artist.seconds)} {minutesWord(artist.seconds)} juntos.</Line>
      </Pictured>
    ) } : null,
    topArtists.length > 1 ? { key: 'artists', image: artistImage, body: <>
      <Kicker>Tus artistas más escuchados</Kicker>
      <TopFive entries={topArtists} lying={lying} picture={entry => <CreatorAvatar creator={entry} size={52} />} />
    </> } : null,
    song ? { key: 'song', image: songImage, body: (
      <Pictured label="Tu canción favorita" lying={lying} picture={<Artwork track={song} size={pictureSize(240, .6)} />}>
        <Big>{song.title}</Big>
        <Line>{song.artist}</Line>
        <View style={ui.action}><ActionButton icon="play" strong onPress={() => onPlay(song)}>Escuchar</ActionButton></View>
      </Pictured>
    ) } : null,
    topTracks.length > 1 ? { key: 'songs', image: songImage, body: <>
      <Kicker>Tus canciones más escuchadas</Kicker>
      <TopFive entries={topTracks} lying={lying} picture={entry => <Artwork track={entry} size={52} />} />
    </> } : null,
    topGenre || totals.peak ? { key: 'more', image: artistImage, body: <>
      {topGenre ? <><Kicker>Tu género</Kicker><Big>{topGenre}</Big></> : null}
      {totals.peak ? <View style={[ui.stack, topGenre && ui.apart]}>
        <Kicker>Tu día con más música</Kicker>
        <Line style={ui.strong}>{dayFormat.format(new Date(totals.peak.key + 'T12:00:00'))}</Line>
        <Line>{minutes(totals.peak.seconds)} {minutesWord(totals.peak.seconds)} en un solo día.</Line>
      </View> : null}
    </> } : null,
    { key: 'end', image: songImage, body: <>
      <Kicker>Gracias por escuchar</Kicker>
      <Big>Así suena tu {totals.year}</Big>
      <View style={ui.actions}>
        <ActionButton icon="share" strong onPress={onShare}>Compartir</ActionButton>
        <ActionButton icon="x" onPress={onClose}>Cerrar</ActionButton>
      </View>
    </> },
  ].filter(Boolean);

  const show = position => {
    if (position < 0 || position >= slides.length) return;
    setIndex(position);
    list.current?.scrollToIndex({ index: position, animated: !reduceMotion });
  };
  // Where on the page, not on the picture or the word under the finger. After the last slide a tap closes the recap.
  const tap = event => {
    if (event.nativeEvent.pageX < width / 3) show(index - 1);
    else if (index === slides.length - 1) onClose();
    else show(index + 1);
  };

  return (
    <View style={ui.root} onAccessibilityEscape={onClose}>
      {/* A list for each width: turning the phone keeps the slide on screen. */}
      <FlatList key={width} ref={list} horizontal pagingEnabled data={slides} keyExtractor={slide => slide.key} showsHorizontalScrollIndicator={false}
        initialScrollIndex={index} getItemLayout={(_, position) => ({ length: width, offset: width * position, index: position })}
        onMomentumScrollEnd={event => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: position }) => (
          <Slide width={width} image={item.image} padding={padding} shown={position === index} onPress={tap}>{item.body}</Slide>
        )} />
      <View pointerEvents="box-none" style={[ui.chrome, { paddingTop: insets.top, paddingLeft: insets.left + spacing.md, paddingRight: insets.right + spacing.md }]}>
        <View accessible style={ui.progress} accessibilityRole="adjustable" accessibilityLabel="Pantalla del resumen"
          accessibilityValue={{ text: `${index + 1} de ${slides.length}` }}
          accessibilityActions={[{ name: 'increment', label: 'Siguiente' }, { name: 'decrement', label: 'Anterior' }]}
          onAccessibilityAction={event => show(index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}>
          {slides.map((slide, position) => (
            <View key={slide.key} style={[ui.segment, { backgroundColor: position <= index ? heroColor.text : heroColor.text + '44' }]} />
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el resumen" onPress={onClose} hitSlop={12} style={ui.close}>
          <Feather name="x" size={24} color={heroColor.text} />
        </Pressable>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  root: { flex: 1, backgroundColor: heroColor.background },
  slide: { overflow: 'hidden' },
  backdrop: { ...StyleSheet.absoluteFill, transform: [{ scale: 1.3 }] },
  fill: { flexGrow: 1 },
  middle: { justifyContent: 'center' },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: spacing.md },
  stack: { gap: spacing.md },
  apart: { marginTop: spacing.lg },
  beside: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  columns: { flexDirection: 'row', gap: spacing.xl },
  kicker: { ...type.kicker, color: heroColor.detail, fontSize: 12 },
  big: { color: heroColor.text, fontFamily: fonts.display, fontSize: 46, lineHeight: 50, letterSpacing: -0.8, fontWeight: 'normal' },
  huge: { fontFamily: fonts.displayItalic, fontSize: 96, lineHeight: 100, letterSpacing: -2 },
  line: { color: heroColor.text, fontSize: 18, lineHeight: 25 },
  strong: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, fontWeight: 'normal' },
  dim: { color: heroColor.detail },
  small: { fontSize: 14, lineHeight: 19 },
  picture: { alignItems: 'flex-start' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rank: { width: 28, color: heroColor.accent, fontFamily: fonts.displayItalic, fontSize: 30, fontWeight: 'normal', textAlign: 'center' },
  grow: { flex: 1, minWidth: 0 },
  action: { marginTop: spacing.sm, alignItems: 'flex-start' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  chrome: { position: 'absolute', top: 0, left: 0, right: 0 },
  progress: { flexDirection: 'row', gap: 4, paddingVertical: spacing.sm },
  segment: { flex: 1, height: 3, borderRadius: 2 },
  close: { alignSelf: 'flex-end', padding: 4 },
});
