import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useKeepAwake } from 'expo-keep-awake';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { windows } from '../app/windows.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { LivingCover } from '../components/LivingCover.js';
import { useClock } from '../components/motion.js';
import { DeskKey, keyRadius } from '../desk/DeskKey.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, durations, fonts, spacing } from '../theme/tokens.js';
import { LoadingRing } from './LoadingRing.js';
import { mayHaveLyrics, withIntro } from './lyricLines.js';
import { useLyrics, useSungLine } from './LyricsView.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { LiveTimeline } from './Transport.js';
import { playbackSeconds } from './usePlaybackTime.js';
import { VolumeSlider } from './VolumeSlider.js';

// With the music on, the keys and the pointer leave once nobody has moved anything for this long.
const patience = 3500;
const jump = 15;
const noLines = [];
const repeatLabels = { off: 'Repetir: desactivado', all: 'Repetir todo', one: 'Repetir esta canción' };

/** Whether the room is only looked at: nobody has touched the mouse or a key for a while. `may` is whether it can be. */
function useQuiet(may) {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    let timer = 0;
    let place = '';
    const wake = () => {
      clearTimeout(timer);
      setQuiet(false);
      if (may) timer = window.setTimeout(setQuiet, patience, true);
    };
    // What moves under a pointer that is still also tells of a move.
    const moved = event => {
      const at = event.screenX + ' ' + event.screenY;
      if (at === place) return;
      place = at;
      wake();
    };
    wake();
    window.addEventListener('pointermove', moved);
    for (const name of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(name, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', moved);
      for (const name of ['pointerdown', 'keydown', 'wheel']) window.removeEventListener(name, wake);
    };
  }, [may]);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-quiet', quiet);
    return () => { document.documentElement.removeAttribute('data-quiet'); };
  }, [quiet]);
  return quiet;
}

/** The line that is being sung, as large as it can be read from the sofa, and the one that follows it. */
function SungNow({ lines, audio, size }) {
  const { color, reduceMotion } = useFolioTheme();
  const index = useSungLine(lines, audio);
  const next = lines.slice(index + 1).find(line => line.text)?.text;
  return (
    <View style={{ minHeight: size * 4.1, gap: size * .34 }}>
      <Animated.View key={index} entering={reduceMotion ? FadeIn.duration(durations.fast) : FadeInDown.duration(durations.emphasis)}>
        <Text numberOfLines={2} style={[ui.sung, { color: color.ink, fontSize: size, lineHeight: size * 1.18 }]}>{lines[index]?.text || '· · ·'}</Text>
      </Animated.View>
      {next ? <Text numberOfLines={1} style={[ui.sung, { color: color.soft, fontSize: size * .62, lineHeight: size * .8 }]}>{next}</Text> : null}
    </View>
  );
}

/** Something else to listen to, without leaving the room: one press, and it sounds. */
function RoomMusic({ sources, onClose }) {
  const { color, styles } = useFolioTheme();
  return (
    <View style={[styles.grow, ui.music]}>
      <View style={ui.musicHead}>
        <Text accessibilityRole="header" style={[styles.grow, ui.musicTitle, { color: color.ink }]}>Tu música</Text>
        <DeskKey icon="x" iconSize={22} size={44} label="Volver a la canción" tint={color.ink} onPress={onClose} />
      </View>
      <ScrollView style={styles.grow} contentContainerStyle={ui.rows}>
        {sources.length ? sources.map(({ id, title, detail, cover, icon, onPlay }) => (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Reproducir ${title}, ${detail}`} onPress={() => { onPlay(); onClose(); }}
            style={({ pressed }) => [ui.row, { backgroundColor: alpha(color.ink, .08) }, pressed && styles.pressed]}>
            {cover ?? <View style={[ui.rowIcon, { backgroundColor: alpha(color.ink, .12) }]}><Ionicons accessible={false} name={icon} size={26} color={color.ink} /></View>}
            <View style={styles.grow}>
              <Text numberOfLines={1} style={[ui.rowTitle, { color: color.ink }]}>{title}</Text>
              <Text numberOfLines={1} style={[ui.rowDetail, { color: color.soft }]}>{detail}</Text>
            </View>
            <Ionicons accessible={false} name="play" size={22} color={color.ink} />
          </Pressable>
        )) : <Text style={[ui.rowDetail, { color: color.soft }]}>Aquí estarán tus favoritos y tus playlists cuando tengan canciones.</Text>}
      </ScrollView>
    </View>
  );
}

/**
 * Modo sala: what Modo coche y mesilla is for a phone, on a computer. The whole screen for what sounds, to be read from the other end of the room: the
 * cover, the title, the line that is sung, what comes next and the time. The keys come out with the mouse and leave with it, and the screen
 * stays on. It takes the whole screen by itself, and gives it back (desktop/main/index.js).
 */
export function RoomMode({ audio, saved, editable, onSave, sources, volume, onBack }) {
  useKeepAwake();
  const { color, styles, reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const [choosing, setChoosing] = useState(false);
  const { track, status, session, canNext, canSeek, canSetVolume, skip, seekTo, playIcon, playLabel, togglePlayback, shuffle, toggleShuffle, repeat, cycleRepeat } = audio;
  const quiet = useQuiet(Boolean(status.playing) && !choosing);
  const time = useClock(true, 5_000);
  useEffect(() => {
    windows?.room(true).catch(() => {});
    return () => { windows?.room(false).catch(() => {}); };
  }, []);
  const lyrics = useLyrics(track, audio, mayHaveLyrics(track));
  // Of a piece of the song nobody knows which line sounds.
  const timed = audio.format?.excerpt ? noLines : lyrics.data?.lines ?? noLines;
  const lines = useMemo(() => withIntro(timed), [timed]);

  const lying = width > height;
  const side = Math.round(Math.max(24, width * .05));
  const cover = Math.round(Math.max(180, lying ? Math.min(height * .58, width * .36) : Math.min(width * .7, height * .38)));
  const room = lying ? width - side * 2 - cover - side : width - side * 2;
  const titled = Math.round(Math.max(30, Math.min(lines.length ? 76 : 108, height * (lines.length ? .085 : .125), room * .13)));
  const { name } = splitTitle(track.title);
  const following = session.upNext[0];
  const to = by => seekTo(Math.max(0, Math.min(status.duration, playbackSeconds(audio) + by)), session.revision);
  const well = { backgroundColor: alpha(color.ink, .09) };
  const key = { size: 46, iconSize: 22, tint: color.ink, style: well };
  const leaves = [!reduceMotion && ui.eases, quiet && ui.gone];
  return (
    <View style={[styles.grow, { paddingHorizontal: side }]}>
      <View style={ui.head}>
        <View pointerEvents={quiet ? 'none' : 'auto'} style={[ui.headKeys, ...leaves]}>
          <DeskKey icon="chevron-left" iconSize={22} size={40} text="Salir" label="Salir del modo sala" tint={color.ink} onPress={onBack} />
        </View>
        <Text accessibilityLabel="Hora" style={[ui.clock, { color: color.ink }]}>{new Date(time).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</Text>
      </View>
      <View style={[styles.grow, ui.middle, { gap: lying ? side : spacing.xl }, lying && ui.lying]}>
        <View style={[ui.song, { width: cover }]}>
          <Animated.View key={track.id} entering={FadeIn.duration(reduceMotion ? durations.fast : durations.emphasis)} style={[ui.cover, { width: cover, height: cover, backgroundColor: color.wash }]}>
            <Artwork track={track} size={cover} radius={0} highResolution />
            <LivingCover track={track} size={cover} playing={Boolean(status.playing)} />
          </Animated.View>
          {track.live ? null : <LiveTimeline key={session.revision} audio={audio} duration={status.duration} revision={session.revision} canSeek={canSeek} onSeek={seekTo} />}
        </View>
        {choosing ? <View style={lying ? ui.words : ui.wordsUnder}><RoomMusic sources={sources} onClose={() => setChoosing(false)} /></View> : (
          <View style={[lying ? ui.words : ui.wordsUnder, ui.copy]}>
            <Animated.View key={session.revision} entering={FadeIn.duration(reduceMotion ? durations.fast : durations.emphasis)}>
              <Text accessibilityRole="header" numberOfLines={lines.length ? 2 : 3} style={[ui.title, { color: color.ink, fontSize: titled, lineHeight: titled * 1.06 }]}>{name}</Text>
              {track.artist ? <Text numberOfLines={1} style={[ui.artist, { color: color.soft, fontSize: Math.max(19, titled * .36), lineHeight: Math.max(26, titled * .5) }]}>{track.artist}</Text> : null}
            </Animated.View>
            {lines.length ? <SungNow key={track.id} lines={lines} audio={audio} size={Math.round(Math.max(22, Math.min(42, height * .048)))} /> : null}
            {following ? <Text numberOfLines={1} style={[ui.next, { color: color.soft }]}>{`Después: ${splitTitle(following.title).name}${following.artist ? `, de ${following.artist}` : ''}`}</Text> : null}
          </View>
        )}
      </View>
      <View pointerEvents={quiet ? 'none' : 'auto'} style={[ui.keys, ...leaves]}>
        <View style={ui.group}>
          {track.live ? null : <>
            <DeskKey {...key} set="ionicons" icon={saved ? 'heart' : 'heart-outline'} on={saved} label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} disabled={!editable} onPress={() => onSave(track)} />
            <DeskKey {...key} set="ionicons" icon="shuffle" on={shuffle} label={shuffle ? 'Aleatorio: activado' : 'Aleatorio: desactivado'} onPress={toggleShuffle} />
            <DeskKey {...key} set="ionicons" icon="repeat" on={repeat !== 'off'} text={repeat === 'one' ? 'Una' : undefined} label={repeatLabels[repeat]} onPress={cycleRepeat} />
          </>}
        </View>
        <View style={[ui.group, ui.transport]}>
          <DeskKey {...key} set="ionicons" icon="play-back" label="Canción anterior" onPress={() => skip(-1)} />
          {track.live ? null : <DeskKey {...key} text={`−${jump} s`} label={`Retroceder ${jump} segundos`} disabled={!canSeek} onPress={() => to(-jump)} />}
          <Pressable accessibilityRole="button" accessibilityLabel={playLabel} onPress={togglePlayback} style={({ pressed }) => [ui.play, { backgroundColor: color.ink }, pressed && styles.pressed]}>
            <LoadingRing active={status.isBuffering} size={72} width={2.5} />
            <PlaybackIcon filled name={playIcon} size={30} color={color.paper} />
          </Pressable>
          {track.live ? null : <DeskKey {...key} text={`+${jump} s`} label={`Avanzar ${jump} segundos`} disabled={!canSeek} onPress={() => to(jump)} />}
          <DeskKey {...key} set="ionicons" icon="play-forward" label="Canción siguiente" disabled={!canNext} onPress={() => skip(1)} />
        </View>
        <View style={[ui.group, ui.end]}>
          {canSetVolume && volume && width > 900 ? <View style={ui.volume}><VolumeSlider value={volume.value} onPreview={audio.previewVolume} onChange={volume.onChange} /></View> : null}
          <DeskKey {...key} set="ionicons" icon="albums-outline" text={width > 1100 ? 'Tu música' : undefined} label="Elegir otra música" on={choosing} onPress={() => setChoosing(open => !open)} />
        </View>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  // The buttons of the window are over its end while it does not take the whole screen.
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64, paddingTop: 34 },
  headKeys: { marginStart: -8 },
  clock: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, fontVariant: ['tabular-nums'] },
  middle: { alignItems: 'center', justifyContent: 'center', minHeight: 0 },
  lying: { flexDirection: 'row' },
  song: { gap: spacing.lg },
  cover: { borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden', boxShadow: '0 18px 60px rgba(0, 0, 0, .36)' },
  words: { flex: 1, minWidth: 0, maxHeight: '100%' },
  wordsUnder: { width: '100%', flexShrink: 1, minHeight: 0 },
  copy: { gap: 26 },
  title: { fontFamily: fonts.display, letterSpacing: -.8 },
  artist: { fontWeight: '600', marginTop: 8 },
  sung: { fontWeight: '700', letterSpacing: -.4 },
  next: { fontSize: 18, lineHeight: 24, fontWeight: '500' },
  keys: { flexDirection: 'row', alignItems: 'center', paddingVertical: 24, gap: 12 },
  group: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // As wide as its keys: with no width of its own, what is beside it would lie over them and take their clicks.
  transport: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', justifyContent: 'center' },
  end: { justifyContent: 'flex-end' },
  play: { width: 64, height: 64, borderRadius: 32, marginHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  volume: { width: 190, marginEnd: 8 },
  eases: /** @type {any} */ ({ transitionProperty: 'opacity', transitionDuration: `${durations.glide}ms`, transitionTimingFunction: 'ease-out' }),
  gone: { opacity: 0 },
  music: { gap: 12, maxHeight: '100%' },
  musicHead: { flexDirection: 'row', alignItems: 'center' },
  musicTitle: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46 },
  rows: { gap: 8, paddingBottom: 8, paddingEnd: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 76, paddingHorizontal: 10, paddingEnd: 20, borderRadius: keyRadius + 4 },
  rowIcon: { width: 60, height: 60, borderRadius: keyRadius, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  rowDetail: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
});
