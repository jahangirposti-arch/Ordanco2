import React, { useRef, useState } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { splitTitle } from '../catalog/cleanTitle.js';
import { artworkSource, artworkTone } from '../components/Artwork.js';
import { ActionButton } from '../components/Controls.js';
import { success } from '../components/haptics.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { fallbackHue, fonts, spacing } from '../theme/tokens.js';
import { brandMark } from '../app/brandAssets.js';
import { appName } from '../app/branding.js';

// The size of a story on Instagram or WhatsApp.
const imageWidth = 1080;
const imageHeight = 1920;

/** The picture itself: the cover large, the song under it, in the colours of the cover. */
function Card({ track, cardRef, width, onReady }) {
  const { color } = useFolioTheme();
  const cover = artworkSource(track, 600);
  const { name, note } = splitTitle(track.title);
  const coverSize = Math.round(width * .74);
  return (
    <View ref={cardRef} collapsable={false} style={[ui.card, { width, height: Math.round(width * imageHeight / imageWidth), backgroundColor: color.paper }]}>
      <LinearGradient colors={[color.action ?? color.elevated, color.paper]} start={{ x: .2, y: 0 }} end={{ x: .8, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* React Native's own image: the capture cannot read the pictures expo-image keeps in the graphics memory. */}
      {cover ? <Image source={cover} onLoadEnd={onReady} fadeDuration={0} style={[ui.cover, { width: coverSize, height: coverSize }]} />
        : <View onLayout={onReady} style={[ui.cover, { width: coverSize, height: coverSize, backgroundColor: fallbackHue(track) }]} />}
      <View style={[ui.copy, { width: coverSize }]}>
        <Text style={[ui.title, { color: color.ink }]} numberOfLines={2} allowFontScaling={false}>{name}</Text>
        {note ? <Text style={[ui.note, { color: color.soft }]} numberOfLines={1} allowFontScaling={false}>{note}</Text> : null}
        <Text style={[ui.artist, { color: color.soft }]} numberOfLines={1} allowFontScaling={false}>{track.artist}</Text>
      </View>
      <View style={ui.brand}>
        <Image source={brandMark} tintColor={color.ink} resizeMode="contain" style={ui.mark} />
        <Text style={[ui.brandName, { color: color.ink }]} allowFontScaling={false}>{appName}</Text>
      </View>
    </View>
  );
}

/**
 * "Compartir como imagen": a card of the song in the colours of its cover, the size of a story, shared as a picture.
 * Its link, when it has one, can be sent as well.
 */
export function SongCard({ track, link, nav }) {
  const { theme } = usePictureTheme({ enabled: true, ...artworkTone(track) });
  const { styles } = theme;
  const { width } = useWindowDimensions();
  const card = useRef(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState('idle');
  const cardWidth = Math.min(300, width - spacing.xxl * 2);
  const share = async () => {
    setState('busy');
    try {
      const file = await captureRef(card, { format: 'png', result: 'tmpfile', width: imageWidth, height: imageHeight });
      success();
      await Sharing.shareAsync(file.startsWith('file:') ? file : 'file://' + file, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: track.title });
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <View style={ui.preview}>
      <View style={ui.sleeve}>
        <FolioTheme.Provider value={theme}>
          <Card track={track} cardRef={card} width={cardWidth} onReady={() => setReady(true)} />
        </FolioTheme.Provider>
      </View>
      {state === 'failed' ? <Text accessibilityRole="alert" style={styles.notice}>No se pudo crear la imagen.</Text> : null}
      <ActionButton icon="share" strong style={ui.button} disabled={!ready || state === 'busy'} onPress={share}>Compartir imagen</ActionButton>
      {link ? <ActionButton icon="link" style={ui.button} onPress={() => nav.shareText(`${track.title} — ${track.artist ?? ''}\n${link}`, track.title)}>
        Compartir el enlace
      </ActionButton> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  card: { alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: 20, overflow: 'hidden' },
  cover: { borderRadius: 14 },
  copy: { gap: 3 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -.4 },
  note: { fontSize: 13, lineHeight: 17 },
  artist: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  brand: { position: 'absolute', bottom: 26, flexDirection: 'row', alignItems: 'center', gap: 7, opacity: .8 },
  mark: { width: 18, height: 18 },
  brandName: { fontSize: 14, fontWeight: '700' },
  preview: { alignItems: 'center', gap: spacing.md },
  sleeve: { borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', marginBottom: spacing.sm },
  button: { alignSelf: 'center' },
});
