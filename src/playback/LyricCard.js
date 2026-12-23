import React, { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { splitTitle } from '../catalog/cleanTitle.js';
import { artworkSource } from '../components/Artwork.js';
import { ActionButton } from '../components/Controls.js';
import { selection, success } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, fallbackHue, fonts, spacing } from '../theme/tokens.js';
import { brandMark } from '../app/brandAssets.js';
import { appName } from '../app/branding.js';
import { cardLines, pickLine } from './lyricLines.js';

// Wide enough for any social network, whatever the phone.
const imageWidth = 1080;

/** The picture itself: some lines of the song in the colours of its cover. */
function Card({ track, lines, cardRef, onLayout, onReady }) {
  const { color } = useFolioTheme();
  const cover = artworkSource(track, 120);
  const { name } = splitTitle(track.title);
  const length = lines.join(' ').length + lines.length * 8;
  const size = length < 70 ? 34 : length < 150 ? 28 : 23;
  return (
    <View ref={cardRef} collapsable={false} onLayout={onLayout} style={[ui.card, { backgroundColor: color.paper }]}>
      <LinearGradient colors={[color.action ?? color.elevated, color.paper]} start={{ x: 0, y: 0 }} end={{ x: .6, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={ui.song}>
        {/* React Native's own image: the capture cannot read the pictures expo-image keeps in the graphics memory. */}
        {cover ? <Image source={cover} onLoadEnd={onReady} fadeDuration={0} style={ui.cover} />
          : <View onLayout={onReady} style={[ui.cover, { backgroundColor: fallbackHue(track) }]} />}
        <View style={ui.songCopy}>
          <Text style={[ui.title, { color: color.ink }]} numberOfLines={1} allowFontScaling={false}>{name}</Text>
          <Text style={[ui.artist, { color: color.soft }]} numberOfLines={1} allowFontScaling={false}>{track.artist}</Text>
        </View>
      </View>
      <View style={ui.lines}>
        {lines.map((line, index) => (
          <Text key={index} style={[ui.line, { color: color.ink, fontSize: size, lineHeight: Math.round(size * 1.18) }]} allowFontScaling={false}>{line}</Text>
        ))}
      </View>
      <View style={ui.brand}>
        <Image source={brandMark} tintColor={color.ink} resizeMode="contain" style={ui.mark} />
        <Text style={[ui.brandName, { color: color.ink }]} allowFontScaling={false}>{appName}</Text>
      </View>
    </View>
  );
}

function Preview({ track, lines, frame, onBack }) {
  const { styles } = useFolioTheme();
  const { width } = useWindowDimensions();
  const card = useRef(null);
  const size = useRef({ width: 1, height: 1 });
  const [ready, setReady] = useState(false);
  const [state, setState] = useState('idle');
  const share = async () => {
    setState('busy');
    try {
      const file = await captureRef(card, { format: 'png', result: 'tmpfile', width: imageWidth,
        height: Math.round(imageWidth * size.current.height / size.current.width) });
      success();
      await Sharing.shareAsync(file.startsWith('file:') ? file : 'file://' + file, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: track.title });
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <ScrollView style={styles.grow} contentContainerStyle={[frame, ui.preview]}>
      <View style={[ui.sleeve, { width: Math.min(380, width - spacing.xxl * 2) }]}>
        <Card track={track} lines={lines} cardRef={card} onReady={() => setReady(true)}
          onLayout={event => { size.current = event.nativeEvent.layout; }} />
      </View>
      {state === 'failed' ? <Text accessibilityRole="alert" style={styles.notice}>No se pudo crear la imagen.</Text> : null}
      <ActionButton icon="share" strong style={ui.button} disabled={!ready || state === 'busy'} onPress={share}>Compartir imagen</ActionButton>
      <ActionButton icon="chevron-left" style={ui.button} onPress={onBack}>Elegir otras líneas</ActionButton>
    </ScrollView>
  );
}

/** Choosing the lines of a song that go on a picture to share, from the one being sung (`start`). */
export function LyricPicker({ track, lines, start = -1, frame, bottomInset }) {
  const { color, styles } = useFolioTheme();
  const [range, setRange] = useState(() => (start >= 0 ? [start, start] : null));
  const [previewing, setPreviewing] = useState(false);
  const scroll = useRef(null);
  if (previewing && range) return <Preview track={track} lines={lines.slice(range[0], range[1] + 1)} frame={frame} onBack={() => setPreviewing(false)} />;
  return (
    <View style={styles.grow}>
      <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={[frame, { paddingBottom: bottomInset + 120 }]} showsVerticalScrollIndicator={false}>
        {lines.map((line, index) => {
          const chosen = range && index >= range[0] && index <= range[1];
          return (
            <Pressable key={index} accessibilityRole="checkbox" accessibilityLabel={line} accessibilityState={{ checked: Boolean(chosen) }}
              onLayout={index === start ? event => scroll.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - 160), animated: false }) : undefined}
              onPress={() => { selection(); setRange(current => pickLine(current, index)); }}
              style={[ui.choice, chosen && { backgroundColor: color.accentSoft }]}>
              <Text style={[ui.choiceText, { color: color.ink, opacity: chosen ? 1 : .5 }]}>{line}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={[ui.foot, { paddingBottom: bottomInset + spacing.lg }]}>
        <LinearGradient pointerEvents="none" colors={[color.paper + '00', color.paper]} locations={[0, .45]} style={StyleSheet.absoluteFill} />
        <ActionButton icon="image" strong style={ui.button} disabled={!range} onPress={() => setPreviewing(true)}>
          {range ? 'Crear imagen' : `Toca hasta ${cardLines} líneas seguidas`}
        </ActionButton>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  card: { padding: 26, gap: 30, overflow: 'hidden' },
  song: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  songCopy: { flex: 1, minWidth: 0 },
  cover: { width: 52, height: 52, borderRadius: 9 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '700' },
  artist: { fontSize: 14, lineHeight: 19 },
  lines: { gap: 8 },
  line: { fontFamily: fonts.display, letterSpacing: -.3 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7, opacity: .8 },
  mark: { width: 18, height: 18 },
  brandName: { fontSize: 14, fontWeight: '700' },
  preview: { alignItems: 'center', gap: spacing.md },
  sleeve: { borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', marginBottom: spacing.md },
  choice: { paddingVertical: 8, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: corner.md, borderCurve: 'continuous' },
  choiceText: { fontSize: 24, lineHeight: 31, fontWeight: '800', letterSpacing: -.4 },
  button: { alignSelf: 'center' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: spacing.xxl, alignItems: 'center' },
});
