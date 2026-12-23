import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useKeepAwake } from 'expo-keep-awake';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { formatTime } from '../catalog/catalog.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { impact, selection } from '../components/haptics.js';
import { BeatingFavorite, PressableScale } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, durations, spacing, springs } from '../theme/tokens.js';
import { LoadingRing, usePlaybackNotice } from './LoadingRing.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { swipeTurn } from './swipeTurn.js';
import { usePlaybackTime } from './usePlaybackTime.js';
import { VolumeControl } from './VolumeSlider.js';

// A sideways swipe anywhere on the page changes the song: far enough, or a flick.
const swipeDistance = 80;
const swipeFlick = 700;
const jump = 15;
const repeatNames = { off: 'Repetir', all: 'Todo', one: 'Una' };
const repeatLabels = { off: 'Repetir: desactivado', all: 'Repetir todo', one: 'Repetir esta canción' };
// Read in a moment, at arm's length: it already starts large, so it grows less than the text of the app.
const growth = 1.25;

/** What the tiles are made of: the page's own dark, thin enough for the cover to be seen through, or a plain well without one. */
function useTile(onPicture) {
  const { color } = useFolioTheme();
  return onPicture ? { backgroundColor: alpha(color.paper, .46), borderColor: alpha(color.ink, .1) } : { backgroundColor: color.wash, borderColor: alpha(color.ink, .06) };
}

/**
 * One of the big buttons: the whole tile is the target, so it can be hit without looking. `strong` is play, solid; one
 * that is on turns solid too, so that its state is seen by its shape and not only by its colour.
 */
function DriveButton({ label, hint, onPress, disabled = false, busy, strong = false, selected, tile, style, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, selected, busy }}
      disabled={disabled} scaleTo={.95} onPress={() => { selection(); onPress(); }}
      style={[ui.button, tile, (strong || selected) && { backgroundColor: color.ink, borderColor: color.ink }, disabled && styles.disabled, style]}>
      {children}
    </PressableScale>
  );
}

/** A button with its name under the icon. `icon` is one of Ionicons, or draws its own with `children`. */
function DriveOption({ icon, name, selected = false, children, ...button }) {
  const { color } = useFolioTheme();
  const tint = selected ? color.paper : color.ink;
  return (
    <DriveButton {...button} selected={selected} style={ui.option}>
      {children ?? <Ionicons accessible={false} name={icon} size={27} color={tint} />}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} maxFontSizeMultiplier={growth} style={[ui.optionText, { color: tint }]}>{name}</Text>
    </DriveButton>
  );
}

/**
 * How far into the song, as a bar and two times in large figures; it cannot be dragged, so a stray touch never seeks.
 * Only this re-renders with the clock, twice a second.
 */
function DriveProgress({ audio }) {
  const { color, reduceMotion } = useFolioTheme();
  const { currentTime, progress } = usePlaybackTime(audio);
  const duration = audio.status.duration > 0 ? audio.status.duration : audio.track.duration ?? 0;
  if (audio.track.live) {
    return (
      <View style={ui.liveRow}>
        <View style={[ui.liveDot, { backgroundColor: color.danger }]} />
        <Text maxFontSizeMultiplier={growth} style={[ui.time, { color: color.ink }]}>En directo</Text>
      </View>
    );
  }
  const shown = Math.max(0, Math.min(100, progress || 0));
  return (
    <View accessible accessibilityLabel={duration ? `${formatTime(currentTime)} de ${formatTime(duration)}` : 'Progreso de la canción'}>
      <View style={[ui.track, { backgroundColor: alpha(color.ink, .22) }]}>
        <View style={[ui.fill, { width: `${shown}%`, backgroundColor: color.ink }, !reduceMotion && ui.fillEase]} />
      </View>
      <View style={ui.times}>
        <Text maxFontSizeMultiplier={growth} style={[ui.time, { color: color.ink }]}>{formatTime(currentTime || 0)}</Text>
        <Text maxFontSizeMultiplier={growth} style={[ui.time, { color: color.ink }]}>{duration ? '-' + formatTime(Math.max(0, duration - (currentTime || 0))) : ''}</Text>
      </View>
    </View>
  );
}

/** Back and forward by seconds, for a podcast, or a verse the road talked over. */
function DriveJumps({ audio, tile }) {
  const { color } = useFolioTheme();
  const { currentTime } = usePlaybackTime(audio);
  const { canSeek, seekTo, session, status } = audio;
  const to = by => seekTo(Math.max(0, Math.min(status.duration, currentTime + by)), session.revision);
  return (
    <View style={ui.row}>
      {[-jump, jump].map(by => (
        <DriveButton key={by} label={by < 0 ? `Retroceder ${jump} segundos` : `Avanzar ${jump} segundos`} disabled={!canSeek} tile={tile} onPress={() => to(by)} style={ui.jump}>
          <Ionicons accessible={false} name="refresh" size={26} color={color.ink} style={by < 0 && ui.mirrored} />
          <Text maxFontSizeMultiplier={growth} style={[ui.jumpText, { color: color.ink }]}>{by < 0 ? '−' : '+'}{jump} s</Text>
        </DriveButton>
      ))}
    </View>
  );
}

/** Something else to listen to, in rows as tall as a button: one touch, and it sounds. */
function DriveMusic({ sources, tile, onClose }) {
  const { color, styles } = useFolioTheme();
  return (
    <View style={[styles.grow, ui.music]}>
      <View style={ui.musicHead}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={growth} style={[ui.title, styles.grow, { color: color.ink }]}>Tu música</Text>
        <DriveButton label="Volver a los controles" tile={tile} onPress={onClose} style={ui.close}>
          <Ionicons accessible={false} name="close" size={30} color={color.ink} />
        </DriveButton>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ui.musicRows}>
        {sources.length ? sources.map(({ id, title, detail, cover, icon, onPlay }) => (
          <DriveButton key={id} label={`Reproducir ${title}`} hint={detail} tile={tile} onPress={() => { onPlay(); onClose(); }} style={ui.source}>
            {cover ?? <View style={[ui.sourceIcon, { backgroundColor: alpha(color.ink, .14) }]}><Ionicons accessible={false} name={icon} size={28} color={color.ink} /></View>}
            <View style={styles.grow}>
              <Text numberOfLines={1} maxFontSizeMultiplier={growth} style={[ui.sourceTitle, { color: color.ink }]}>{title}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={growth} style={[ui.sourceDetail, { color: color.soft }]}>{detail}</Text>
            </View>
            <Ionicons accessible={false} name="play" size={28} color={color.ink} />
          </DriveButton>
        )) : <Text maxFontSizeMultiplier={growth} style={[ui.sourceDetail, { color: color.ink }]}>Aquí estarán tus favoritos y tus playlists cuando tengan canciones.</Text>}
      </ScrollView>
    </View>
  );
}

/**
 * Modo coche, for driving or training, over the cover of the song, out of focus (PlayerModal): what plays, read at a
 * glance, and buttons as big as the screen allows, within reach of the thumb at the foot of the page. A sideways swipe
 * anywhere changes the song too. Lying down (a phone in a car mount) the song and the buttons sit side by side. The
 * screen stays on while it is shown.
 *
 * `sources` is what "Tu música" offers, `volume` the level of the app, when the player has it (VolumeSlider), and
 * `onPicture` whether there is a cover behind.
 */
export function DriveMode({ audio, saved, editable, onSave, padding, sources, volume, onPicture }) {
  useKeepAwake();
  const { color, styles, reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const [choosing, setChoosing] = useState(false);
  const lying = width > height;
  const tight = !lying && height < 700;
  const tile = useTile(onPicture);
  const notice = usePlaybackNotice(audio);
  const { track, status, session, canNext, skip, playIcon, playLabel, togglePlayback, shuffle, toggleShuffle, repeat, cycleRepeat } = audio;
  const following = session.upNext[0];
  const drag = useSharedValue(0);
  const swipe = useMemo(() => {
    const go = delta => {
      impact();
      skip(delta);
    };
    return Gesture.Pan().activeOffsetX([-24, 24]).failOffsetY([-24, 24])
      .onUpdate(event => {
        const blocked = event.translationX < 0 && !canNext;
        drag.set(reduceMotion ? 0 : event.translationX * (blocked ? .12 : .4));
      })
      .onEnd(event => {
        const turn = swipeTurn(event.translationX, event.velocityX, swipeDistance, swipeFlick);
        if (turn < 0 || (turn > 0 && canNext)) scheduleOnRN(go, turn);
      })
      .onFinalize(event => {
        drag.set(withSpring(0, { ...springs.snap, velocity: event.velocityX * .3 }));
      });
  }, [canNext, drag, reduceMotion, skip]);
  const follows = useAnimatedStyle(() => ({ transform: [{ translateX: drag.get() }], opacity: 1 - Math.min(.45, Math.abs(drag.get()) / 300) }));

  if (choosing) return <View style={[styles.grow, { paddingHorizontal: padding }]}><DriveMusic sources={sources} tile={tile} onClose={() => setChoosing(false)} /></View>;

  const next = notice || (following ? `Después: ${splitTitle(following.title).name}` : '');
  const song = (
    <View style={[ui.card, tile]}>
      <Animated.View style={follows}>
        {/* The song changes in a fade, so a glance at the road and back finds the new one without a jump. */}
        <Animated.View key={track.id} entering={FadeIn.duration(reduceMotion ? durations.fast : durations.emphasis)} style={ui.song}>
          <Artwork track={track} size={tight ? 72 : 92} />
          <View style={styles.grow}>
            <Text accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} maxFontSizeMultiplier={growth}
              style={[ui.title, { color: color.ink }]}>{splitTitle(track.title).name}</Text>
            {track.artist ? <Text numberOfLines={1} maxFontSizeMultiplier={growth} style={[ui.artist, { color: color.ink }]}>{track.artist}</Text> : null}
          </View>
        </Animated.View>
      </Animated.View>
      <DriveProgress audio={audio} />
      {next ? <Text accessibilityLiveRegion={notice ? 'polite' : 'none'} numberOfLines={1} maxFontSizeMultiplier={growth}
        style={[ui.next, { color: notice ? color.accent : color.soft }]}>{next}</Text> : null}
    </View>
  );
  const level = volume && audio.canSetVolume ? <View style={[ui.volume, tile]}>
    <VolumeControl large volume={volume} onPreview={audio.previewVolume} />
  </View> : null;
  const controls = <>
    <View style={[ui.transport, lying && ui.transportLying]}>
      <DriveButton label="Canción anterior" tile={tile} onPress={() => skip(-1)} style={ui.side}>
        <Ionicons accessible={false} name="play-back" size={48} color={color.ink} />
      </DriveButton>
      <DriveButton label={playLabel} strong busy={status.isBuffering} onPress={togglePlayback} style={ui.play}>
        <LoadingRing active={status.isBuffering} size={118} width={5} tint={color.paper} />
        <PlaybackIcon filled name={playIcon} size={76} color={color.paper} />
      </DriveButton>
      <DriveButton label="Canción siguiente" tile={tile} disabled={!canNext} onPress={() => skip(1)} style={ui.side}>
        <Ionicons accessible={false} name="play-forward" size={48} color={color.ink} />
      </DriveButton>
    </View>
    {track.live ? null : <DriveJumps audio={audio} tile={tile} />}
    <View style={ui.row}>
      {track.live ? null : <>
        <DriveOption name="Favorita" label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} disabled={!editable} selected={saved} tile={tile} onPress={() => onSave(track)}>
          <BeatingFavorite key={track.id} saved={saved} tint={saved ? color.paper : color.ink} size={25} />
        </DriveOption>
        <DriveOption icon="shuffle" name="Aleatorio" label={shuffle ? 'Aleatorio: activado' : 'Aleatorio: desactivado'} selected={shuffle} tile={tile} onPress={toggleShuffle} />
        <DriveOption icon="repeat" name={repeatNames[repeat]} label={repeatLabels[repeat]} selected={repeat !== 'off'} tile={tile} onPress={cycleRepeat} />
      </>}
      <DriveOption icon="albums" name="Tu música" label="Elegir otra música" hint="Tus favoritos y tus playlists" tile={tile} onPress={() => setChoosing(true)} />
    </View>
  </>;

  return (
    <GestureDetector gesture={swipe}>
      {/* It fits on every phone; it only scrolls with very large text. */}
      <ScrollView style={styles.grow} bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false}
        contentContainerStyle={[ui.page, lying && ui.pageLying, { paddingHorizontal: padding }]}>
        {lying ? <>
          <View style={[styles.grow, ui.column]}>{song}{level}</View>
          <View style={[styles.grow, ui.column]}>{controls}</View>
        </> : <>{song}{controls}{level}</>}
      </ScrollView>
    </GestureDetector>
  );
}

const radius = 28;
const ui = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'flex-end', gap: 10, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  pageLying: { flexDirection: 'row', justifyContent: 'flex-start', gap: spacing.md },
  column: { gap: 10, justifyContent: 'center' },
  card: { borderRadius: radius, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  song: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  title: { fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 },
  artist: { fontSize: 19, lineHeight: 25, fontWeight: '600', marginTop: 2 },
  next: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  // The bar's end follows the clock's reports (every 500 ms) in a straight line, so it moves instead of stepping.
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4 },
  fillEase: { transitionProperty: 'width', transitionDuration: 500, transitionTimingFunction: 'linear' },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  time: { fontSize: 18, lineHeight: 23, fontWeight: '700', fontVariant: ['tabular-nums'] },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  liveDot: { width: 12, height: 12, borderRadius: 6 },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: radius, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', gap: 10 },
  transport: { flexDirection: 'row', gap: 10, flexGrow: 1, maxHeight: 236, minHeight: 104 },
  transportLying: { maxHeight: 200, minHeight: 96 },
  side: { flex: 1 },
  play: { flex: 1.5 },
  jump: { flex: 1, flexDirection: 'row', gap: spacing.sm, minHeight: 58 },
  jumpText: { fontSize: 20, lineHeight: 25, fontWeight: '700', fontVariant: ['tabular-nums'] },
  mirrored: { transform: [{ scaleX: -1 }] },
  option: { flex: 1, gap: 4, minHeight: 74, paddingHorizontal: spacing.xs },
  optionText: { fontSize: 14, lineHeight: 18, fontWeight: '700' },
  volume: { borderRadius: radius, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingVertical: 6 },
  music: { gap: spacing.md, paddingTop: spacing.sm },
  musicHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  close: { width: 60, height: 60, borderRadius: 30 },
  musicRows: { gap: 10, paddingBottom: spacing.lg },
  source: { flexDirection: 'row', justifyContent: 'flex-start', gap: spacing.lg, minHeight: 84, paddingHorizontal: spacing.md, paddingEnd: spacing.xl },
  sourceIcon: { width: 60, height: 60, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  sourceTitle: { fontSize: 21, lineHeight: 27, fontWeight: '700' },
  sourceDetail: { fontSize: 16, lineHeight: 21, fontWeight: '500' },
});
