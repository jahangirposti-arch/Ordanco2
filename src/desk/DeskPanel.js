import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { splitTitle } from '../catalog/cleanTitle.js';
import { AmbientLight } from '../components/AmbientLight.js';
import { Artwork } from '../components/Artwork.js';
import { BeatingFavorite } from '../components/BeatingFavorite.js';
import { IconButton, SegmentedControl } from '../components/Controls.js';
import { LivingCover } from '../components/LivingCover.js';
import { longPress } from '../components/longPress.js';
import { LyricsView } from '../playback/LyricsView.js';
import { mayHaveLyrics } from '../playback/lyricLines.js';
import { QueueEditor } from '../playback/QueueEditor.js';
import { usePlayerTheme } from '../playback/usePlayerTheme.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { deskMargin } from '../theme/layout.js';
import { durations, spacing } from '../theme/tokens.js';
import { DeskKey } from './DeskKey.js';

const side = 16;
const pages = [{ id: 'queue', label: 'A continuación' }, { id: 'lyrics', label: 'Letra' }];

function Sounding({ audio, radio, saved, editable, onSave, page, onPage, onClose, onOpenPlayer, onOpenCreator, onOptions, onSaveQueue, onNotice, width, foot }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { track, status } = audio;
  const { name, note } = splitTitle(track.title);
  // On a low window the cover leaves room for what comes under it.
  const size = Math.round(Math.max(150, Math.min(width - side * 2, (height - top - foot) * .46)));
  const withLyrics = mayHaveLyrics(track);
  const shown = page === 'lyrics' && withLyrics ? 'lyrics' : 'queue';
  return (
    <View style={[ui.panel, { width, backgroundColor: color.paper }]} {...{ dataSet: { drop: 'queue' } }}>
      <AmbientLight track={track} fixed height={Math.round(height * .8)} />
      <View style={ui.head}>
        <Text accessibilityRole="header" style={[styles.kicker, styles.grow]}>Ahora suena</Text>
        <DeskKey icon="maximize-2" iconSize={15} label="Ver en grande" onPress={onOpenPlayer} />
        <DeskKey icon="x" iconSize={17} label="Cerrar este panel" onPress={onClose} />
      </View>
      <Animated.View key={track.id} entering={reduceMotion ? undefined : FadeIn.duration(durations.base)} style={ui.song}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Abrir reproductor: ${track.title}`} onPress={onOpenPlayer} {...longPress(() => onOptions(track))}
          style={[ui.cover, { width: size, height: size, backgroundColor: color.wash }]}>
          <Artwork track={track} size={size} radius={0} highResolution />
          <LivingCover track={track} size={size} playing={Boolean(status.playing)} />
        </Pressable>
        <View style={ui.words}>
          <View style={styles.grow}>
            <Text numberOfLines={2} accessibilityLabel={track.title} style={[ui.title, { color: color.ink }]}>{name}{note ? <Text style={[ui.note, { color: color.soft }]}>{`  ${note}`}</Text> : null}</Text>
            {track.creatorId ? <Pressable accessibilityRole="link" accessibilityLabel={`Ver artista ${track.artist}`} onPress={onOpenCreator} style={({ pressed }) => [ui.artistLink, pressed && styles.pressed]}>
              <Text numberOfLines={1} style={[ui.artist, { color: color.soft }]}>{track.artist}</Text>
            </Pressable> : <Text numberOfLines={1} style={[ui.artist, { color: color.soft }]}>{track.artist}</Text>}
          </View>
          {track.live ? null : <IconButton size={34} selected={saved} disabled={!editable} label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} onPress={() => onSave(track)}>
            <BeatingFavorite key={track.id} saved={saved} tint={saved ? color.accent : color.ink} size={19} />
          </IconButton>}
          <IconButton icon="more-horizontal" iconSize={19} size={34} label="Opciones de canción" onPress={() => onOptions(track)} />
        </View>
      </Animated.View>
      {withLyrics ? <View style={ui.pages}><SegmentedControl wide items={pages} value={shown} onChange={onPage} label="Qué se ve en el panel" /></View> : null}
      <View style={[styles.grow, ui.body, { paddingBottom: shown === 'queue' ? 0 : foot }]}>
        {shown === 'lyrics' ? <LyricsView key={track.id} track={track} audio={audio} padding={side} small />
          : <QueueEditor inside padding={side} covered={0} foot={foot} audio={audio} radio={radio} onSave={editable ? onSaveQueue : undefined} onNotice={onNotice} />}
      </View>
    </View>
  );
}

/**
 * What sounds, along the end of the window of a computer: its cover, alive, over what comes next or the lyrics. It is in the
 * colours of the cover, as Now Playing is.
 */
export function DeskPanel(props) {
  const theme = usePlayerTheme(props.audio.track);
  return <FolioTheme.Provider value={theme}><Sounding {...props} /></FolioTheme.Provider>;
}

const ui = StyleSheet.create({
  panel: { overflow: 'hidden', borderRadius: 14, marginEnd: deskMargin, marginBottom: deskMargin },
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: side, paddingEnd: 8, minHeight: 42 },
  song: { paddingStart: side, paddingEnd: 10, gap: spacing.md, marginTop: spacing.xs },
  cover: { alignSelf: 'center', marginEnd: side - 10, borderRadius: 16, borderCurve: 'continuous', overflow: 'hidden' },
  words: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -.2 },
  note: { fontSize: 13, fontWeight: '400' },
  artistLink: { alignSelf: 'flex-start', maxWidth: '100%' },
  artist: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  pages: { paddingHorizontal: side, marginTop: spacing.md },
  body: { marginTop: spacing.sm, minHeight: 0 },
});
