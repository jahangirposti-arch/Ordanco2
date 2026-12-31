import React, { useEffect, useEffectEvent, useImperativeHandle, useState } from 'react';
import { AppState, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { formatTime } from '../catalog/catalog.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { SystemBars } from '../components/SystemBars.js';
import { artworkTone, pictureSource } from '../components/Artwork.js';
import { BeatingFavorite } from '../components/BeatingFavorite.js';
import { Disc } from '../components/Disc.js';
import { FitText } from '../components/FitText.js';
import { selection } from '../components/haptics.js';
import { PressableScale, useLasting } from '../components/motion.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { playTone } from '../theme/coverTone.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, blur, curves, durations, fonts, motion, spacing, touch, type } from '../theme/tokens.js';
import { LoadingRing, usePlaybackNotice } from './LoadingRing.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { PlayerArtwork, useCoverCamera } from './PlayerArtwork.js';
import { sleepText } from './PlayerTools.js';
import { useReelPan, useSongReel } from './SongReel.js';
import { VolumeControl } from './VolumeSlider.js';
import { clockParts, drift, figure, isNight, nextSleep, standFace } from './nightClock.js';
import { useBattery } from './useBattery.js';
import { playbackSeconds, usePlaybackTime } from './usePlaybackTime.js';

const black = '#000000';
// The buttons that are not always there stay this long after a touch; the music to choose from stays longer, for it is read.
const inSight = 8000;
const browsing = 30_000;
// At night the light goes down to this once they are gone.
const dimmed = .5;
// Off the charger, the screen is not kept on any longer below this. By the bed, a phone has to get to the morning, and to its alarm.
const lowest = { day: .1, night: .2 };
const jump = 15;
// Between one key and another.
const apart = 10;
// Read in a moment, at arm's length: it already starts large, so it grows less than the text of the app. On a tablet it starts larger.
const growth = 1.25;
const tablet = { from: 600, larger: 1.35 };
// A sideways swipe anywhere changes the song: far enough, or a flick.
const swipeDistance = 80;
const swipeFlick = 700;
const repeatNames = { off: 'Repetir', all: 'Todo', one: 'Una' };
const repeatLabels = { off: 'Repetir: desactivado', all: 'Repetir todo', one: 'Repetir esta canción' };
const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const lighting = { transitionProperty: 'opacity', transitionDuration: durations.fast, transitionTimingFunction: motion.cssEaseOut };
const lifting = { transitionProperty: 'transform', transitionDuration: durations.emphasis, transitionTimingFunction: motion.cssEaseOut };

/** "Martes 29 de diciembre". */
function dayName(date) {
  const line = dayFormat.format(date).replace(',', '');
  return line[0].toUpperCase() + line.slice(1);
}

const at = ({ x, y, width, height }) => /** @type {const} */ ({ position: 'absolute', left: x, top: y, width, height });
/** What is not to be found by a screen reader while it cannot be seen. */
const unseen = hidden => ({ accessibilityElementsHidden: hidden, importantForAccessibility: hidden ? /** @type {const} */ ('no-hide-descendants') : /** @type {const} */ ('auto') });

/** The time, told again as each minute starts and when the app comes back. */
function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer;
    const wait = () => { timer = setTimeout(turn, 60_020 - Date.now() % 60_000); };
    function turn() {
      setNow(Date.now());
      wait();
    }
    wait();
    const back = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      clearTimeout(timer);
      turn();
    });
    return () => {
      clearTimeout(timer);
      back.remove();
    };
  }, []);
  return now;
}

/** Mounted, it keeps the screen on. */
function StayAwake() {
  useKeepAwake();
  return null;
}

/** Figures of the clock, each one by itself: only the ones that change come in anew. */
function Figures({ value, style }) {
  const { reduceMotion } = useFolioTheme();
  return [...value].map((digit, place) => (
    <Animated.Text key={`${place}${digit}`} entering={reduceMotion ? undefined : FadeIn.duration(900)} allowFontScaling={false} style={style}>{digit}</Animated.Text>
  ));
}

/** The time, as large as `font`, its minutes in the colour of the cover. The two points breathe, except at night. */
function Clock({ date, font, tint, still }) {
  const { color } = useFolioTheme();
  const { hours, minutes } = clockParts(date);
  const breath = useSharedValue(1);
  useEffect(() => {
    breath.set(still ? withTiming(.7, { duration: 400 })
      : withRepeat(withSequence(withTiming(.3, { duration: 1000, easing: curves.easeInOut }), withTiming(1, { duration: 1000, easing: curves.easeInOut })), -1));
  }, [breath, still]);
  const breathing = useAnimatedStyle(() => ({ opacity: breath.get() }));
  // The figures only fill the middle of the line of a serif: what is over and under them does not take up room.
  const digits = { fontFamily: fonts.display, fontSize: font, lineHeight: Math.round(font * 1.3), marginTop: -Math.round(font * .25), marginBottom: -Math.round(font * .29), color: color.ink, includeFontPadding: false };
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={`Son las ${hours}:${minutes}`} style={ui.clock}>
      <Figures value={hours} style={digits} />
      <Animated.View style={breathing}><Text allowFontScaling={false} style={[digits, { transform: [{ translateY: -font * .12 }] }]}>:</Text></Animated.View>
      <Figures value={minutes} style={[digits, { color: tint }]} />
    </View>
  );
}

/** The cover out of focus, on the side where it is, and black from there on: a screen like that of a phone gives no light where it is black. */
function Glow({ track, lying, covered }) {
  const { solidSurfaces, ambient, reduceMotion } = useFolioTheme();
  const source = !track || solidSurfaces || ambient === false ? null : pictureSource(track, 120);
  if (!source) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.clip]}>
      <Image accessible={false} source={source} contentFit="cover" cachePolicy="memory-disk" blurRadius={Platform.OS === 'ios' ? blur.ambientIOS : blur.ambientAndroid}
        transition={reduceMotion ? 0 : 700} style={[StyleSheet.absoluteFill, ui.oversize]} />
      <LinearGradient colors={covered ? ['rgba(0, 0, 0, .42)', 'rgba(0, 0, 0, .8)', 'rgba(0, 0, 0, .94)'] : ['rgba(0, 0, 0, .7)', 'rgba(0, 0, 0, .84)', 'rgba(0, 0, 0, .92)']}
        locations={[0, .5, 1]} start={{ x: 0, y: 0 }} end={lying ? { x: 1, y: .2 } : { x: .2, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** The day, how much battery there is and how long the music has left, on one line. */
function DayLine({ date, charging, level, short, timer, tint, start = false }) {
  const { color } = useFolioTheme();
  return (
    <View pointerEvents="none" style={[ui.day, start && ui.dayStart]}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[ui.dayText, ui.dayName, { color: color.soft }]}>{dayName(date)}</Text>
      {level === null ? null : <View accessible accessibilityLabel={`Batería al ${Math.round(level * 100)} por ciento${charging ? ', cargando' : ''}`} style={ui.beside}>
        {charging ? <Ionicons accessible={false} name="flash" size={13} color={tint} /> : null}
        <Text maxFontSizeMultiplier={1.15} style={[ui.dayText, { color: short ? color.danger : color.soft }]}>{Math.round(level * 100)} %</Text>
      </View>}
      {timer ? <View accessible accessibilityLabel={`La música se apaga: ${timer}`} style={ui.beside}>
        <Ionicons accessible={false} name="moon" size={12} color={tint} />
        <Text maxFontSizeMultiplier={1.15} style={[ui.dayText, { color: color.soft }]}>{timer}</Text>
      </View> : null}
    </View>
  );
}

/** A song of the reel (SongReel.js) where it goes by: it leaves to its side while the one beside it comes in. `fade` is how soon it is gone. */
function Passing({ song: { at: spot, current }, place, step, fade, style, children }) {
  const passing = useAnimatedStyle(() => {
    const away = spot - place.get();
    return { opacity: Math.max(0, 1 - Math.abs(away) * fade), transform: [{ translateX: away * step }] };
  });
  return <Animated.View pointerEvents="none" {...unseen(!current)} style={[StyleSheet.absoluteFill, style, passing]}>{children}</Animated.View>;
}

/**
 * One of the keys: the whole tile is the target, so that it can be hit without looking. One that is on lights up whole, so that it is seen by
 * its shape and not only by its colour.
 */
function StandKey({ label, hint, onPress, disabled = false, busy, selected, style, children }) {
  const { color, styles, solidSurfaces, reduceMotion } = useFolioTheme();
  const well = solidSurfaces ? { backgroundColor: color.wash, borderColor: color.lineStrong } : { backgroundColor: alpha(color.ink, .1), borderColor: alpha(color.ink, .1) };
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, selected, busy }}
      disabled={disabled} scaleTo={.95} onPress={() => { selection(); onPress(); }} style={[ui.key, well, disabled && styles.disabled, style]}>
      {selected === undefined ? null : <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.ink, opacity: selected ? 1 : 0 }, !reduceMotion && lighting]} />}
      {children}
    </PressableScale>
  );
}

/** One of the other buttons, with its name under the icon. `icon` is one of Ionicons, or it draws its own with `children`. */
function Option({ icon, name, selected, wide = false, mirrored = false, cell, children, ...key }) {
  const { color } = useFolioTheme();
  const tint = selected ? color.paper : color.ink;
  return (
    <StandKey {...key} selected={selected} style={[ui.option, { width: wide ? cell.width * 2 + apart : cell.width }]}>
      {children ?? <Ionicons accessible={false} name={icon} size={cell.icon} color={tint} style={mirrored && ui.mirrored} />}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} maxFontSizeMultiplier={growth}
        style={[ui.optionText, { color: tint, fontSize: cell.text, lineHeight: Math.round(cell.text * 1.3) }]}>{name}</Text>
    </StandKey>
  );
}

/** The buttons that are wanted now and then: back and forward by seconds, the timer, the favourite, the order, other music and only the clock. */
function Panel({ audio, frame, lying, saved, editable, covered, timer, onSave, onCovered, onMusic }) {
  const { color } = useFolioTheme();
  const { track, status, session, sleep, canSeek, seekTo, shuffle, toggleShuffle, repeat, cycleRepeat, setSleepTimer } = audio;
  const [columns, lines] = track.live ? lying ? [2, 2] : [3, 1] : lying ? [3, 3] : [4, 2];
  const across = (frame.width - apart * (columns - 1)) / columns;
  const side = Math.min(across, (frame.height - apart * (lines - 1)) / lines);
  const cell = { width: across, icon: Math.round(Math.max(20, Math.min(32, side * .36))), text: Math.round(Math.max(11, Math.min(16, side * .19))) };
  const to = by => seekTo(Math.max(0, Math.min(status.duration, playbackSeconds(audio) + by)), session.revision);
  const [back, forward] = [-jump, jump].map(by => (
    <Option key={by} cell={cell} icon="refresh" mirrored={by < 0} name={`${by < 0 ? '−' : '+'}${jump} s`} label={by < 0 ? `Retroceder ${jump} segundos` : `Avanzar ${jump} segundos`}
      disabled={!canSeek} onPress={() => to(by)} />
  ));
  const asleep = <Option key="sleep" cell={cell} icon={sleep ? 'moon' : 'moon-outline'} name={timer ?? 'Dormir'} label={timer ? `Temporizador: ${timer}` : 'Temporizador de apagado'}
    selected={Boolean(sleep)} onPress={() => setSleepTimer(nextSleep(sleep))} />;
  const clock = <Option key="clock" cell={cell} icon={covered ? 'time-outline' : 'image-outline'} name={covered ? 'Solo reloj' : 'Portada'}
    label={covered ? 'Ver solo el reloj' : 'Ver también la portada y las teclas'} onPress={onCovered} />;
  const music = <Option key="music" cell={cell} wide={lying} icon="albums" name="Tu música" label="Elegir otra música" hint="Tus favoritos y tus playlists" onPress={onMusic} />;
  const rows = track.live ? lying ? [[asleep, clock], [music]] : [[asleep, clock, music]] : (() => {
    const order = [
      <Option key="save" cell={cell} name="Favorita" label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} disabled={!editable} selected={saved} onPress={() => onSave(track)}>
        <BeatingFavorite key={track.id} saved={saved} tint={saved ? color.paper : color.ink} size={cell.icon - 2} />
      </Option>,
      <Option key="shuffle" cell={cell} icon="shuffle" name="Aleatorio" label={shuffle ? 'Aleatorio: activado' : 'Aleatorio: desactivado'} selected={shuffle} onPress={toggleShuffle} />,
      <Option key="repeat" cell={cell} icon="repeat" name={repeatNames[repeat]} label={repeatLabels[repeat]} selected={repeat !== 'off'} onPress={cycleRepeat} />,
    ];
    return lying ? [[back, forward, asleep], order, [clock, music]] : [[back, forward, asleep, clock], [...order, music]];
  })();
  return rows.map((row, line) => <View key={line} style={ui.row}>{row}</View>);
}

/**
 * How far into the song it is, on the key that plays it: a bar and two times in large figures. It cannot be dragged, so that a stray touch
 * never seeks. Only this is drawn again with the clock, twice a second.
 */
function KeyProgress({ audio, wide, ink }) {
  const { color, reduceMotion, screenReaderEnabled } = useFolioTheme();
  const { currentTime, progress } = usePlaybackTime(audio);
  const seconds = currentTime || 0;
  const duration = audio.status.duration > 0 ? audio.status.duration : audio.track.duration ?? 0;
  const share = Math.max(0, Math.min(1, (progress || 0) / 100));
  const done = useSharedValue(share);
  useEffect(() => {
    // It runs along between one report and the next, and to a far place, another song or another verse, it goes at once.
    done.set(reduceMotion || Math.abs(share - done.get()) > .03 ? withTiming(share, { duration: reduceMotion ? 0 : durations.base }) : withTiming(share, { duration: 500, easing: curves.linear }));
  }, [done, reduceMotion, share]);
  const running = useAnimatedStyle(() => ({ transform: [{ translateX: `${(done.get() - 1) * 100}%` }] }));
  const text = [ui.time, wide && ui.timeWide, { color: ink }];
  if (audio.track.live) {
    return (
      <View pointerEvents="none" accessible={screenReaderEnabled} style={[ui.told, ui.live]}>
        <View style={[ui.liveDot, { backgroundColor: color.danger }]} />
        <Text maxFontSizeMultiplier={1.1} style={text}>En directo</Text>
      </View>
    );
  }
  return (
    <View pointerEvents="none" accessible={screenReaderEnabled} accessibilityLabel={duration ? `${formatTime(seconds)} de ${formatTime(duration)}` : 'Progreso de la canción'} style={ui.told}>
      <View style={[ui.times, wide && ui.timesWide]}>
        <Text maxFontSizeMultiplier={1.1} style={text}>{formatTime(seconds)}</Text>
        <Text maxFontSizeMultiplier={1.1} style={text}>{duration ? '-' + formatTime(Math.max(0, duration - seconds)) : ''}</Text>
      </View>
      <View style={[ui.track, { backgroundColor: alpha(ink, .22) }]}><Animated.View style={[ui.done, { backgroundColor: ink }, running]} /></View>
    </View>
  );
}

/** The key that plays and stops, in the colour of the cover and with how far it is into the song. At night, only its edge gives light. */
function PlayKey({ audio, height, wide, tone, night, resting }) {
  const { reduceMotion, screenReaderEnabled } = useFolioTheme();
  const { status, playIcon, playLabel, togglePlayback } = audio;
  const ink = night ? tone : black;
  // By the bed nothing moves while nobody looks at it.
  const told = !(night && resting);
  const icon = Math.round(Math.min(72, height * (wide ? .56 : .44)));
  const progress = told ? <KeyProgress key={audio.session.revision} audio={audio} wide={wide} ink={ink} /> : null;
  return (
    <View style={ui.play}>
      <StandKey label={playLabel} busy={status.isBuffering} onPress={togglePlayback}
        style={[ui.whole, night ? { backgroundColor: alpha(tone, .14), borderColor: alpha(tone, .4) } : { backgroundColor: tone, borderColor: tone }]}>
        <Animated.View style={[ui.centred, { width: icon * 1.6, height: icon * 1.6, transform: [{ translateY: told ? wide ? -4 : -16 : 0 }] }, !reduceMotion && lifting]}>
          <LoadingRing active={status.isBuffering} size={icon * 1.5} width={4} tint={ink} />
          <PlaybackIcon filled name={playIcon} size={icon} color={ink} />
        </Animated.View>
        {screenReaderEnabled ? null : progress}
      </StandKey>
      {screenReaderEnabled ? progress : null}
    </View>
  );
}

/** Something else to listen to, in rows as tall as a button: one touch, and it sounds. */
function Music({ sources, side, onClose }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(durations.base)} exiting={reduceMotion ? undefined : FadeOut.duration(durations.fast)}
      style={[StyleSheet.absoluteFill, ui.music, { paddingTop: side.top, paddingLeft: side.left, paddingRight: side.right }]}>
      <View style={ui.musicHead}>
        <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={growth} style={[styles.grow, ui.musicTitle, { color: color.ink }]}>Tu música</Text>
        <StandKey label="Volver al reloj" onPress={onClose} style={ui.back}><Ionicons accessible={false} name="close" size={30} color={color.ink} /></StandKey>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.grow} contentContainerStyle={[ui.rows, { paddingBottom: side.bottom }]}>
        {sources.length ? sources.map(({ id, title, detail, cover, icon, onPlay }) => (
          <StandKey key={id} label={`Reproducir ${title}`} hint={detail} onPress={() => { onPlay(); onClose(); }} style={ui.source}>
            {cover ?? <View style={[ui.sourceIcon, { backgroundColor: alpha(color.ink, .14) }]}><Ionicons accessible={false} name={icon} size={28} color={color.ink} /></View>}
            <View style={styles.grow}>
              <Text numberOfLines={1} maxFontSizeMultiplier={growth} style={[ui.sourceTitle, { color: color.ink }]}>{title}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={growth} style={[ui.sourceDetail, { color: color.soft }]}>{detail}</Text>
            </View>
            <Ionicons accessible={false} name="play" size={28} color={color.ink} />
          </StandKey>
        )) : <Text maxFontSizeMultiplier={growth} style={[ui.sourceDetail, { color: color.ink }]}>Aquí estarán tus favoritos y tus playlists cuando tengan canciones.</Text>}
      </ScrollView>
    </Animated.View>
  );
}

function Face({ ref, audio, auto, fades, covered, saved, editable, sources, volume, onSave, onCovered, onClosed }) {
  const { color, reduceMotion, livingCovers, screenReaderEnabled, pictureColors } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const { track, status, session, sleep, canNext, canSetVolume, skip, togglePlayback } = audio;
  const now = useMinute();
  const date = new Date(now);
  const night = isNight(date.getHours());
  const { charging, level } = useBattery(true);
  const notice = usePlaybackNotice(audio);
  const reel = useSongReel(audio, reduceMotion);
  const large = Math.min(width, height) >= tablet.from ? tablet.larger : 1;
  const side = { top: Math.max(insets.top, spacing.lg), bottom: Math.max(insets.bottom + spacing.xs, spacing.lg), left: Math.max(insets.left, spacing.lg) + spacing.xs, right: Math.max(insets.right, spacing.lg) + spacing.xs };
  const room = { width: width - side.left - side.right, height: height - side.top - side.bottom };
  const face = standFace({ ...room, scale: Math.max(.85, Math.min(growth, fontScale)) * large, empty: !track });
  const tint = playTone(pictureColors, { ink: color.ink, paper: black });
  const camera = useCoverCamera(Boolean(status.playing) && !reduceMotion && livingCovers !== false && !night);

  // Opened by hand, the other buttons are there at first, for one to know that they exist.
  const [asked, setAsked] = useState(auto ? 0 : 1);
  const [held, setHeld] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const shown = asked > 0 || screenReaderEnabled;
  useEffect(() => {
    // Not under a finger, nor from under a screen reader, whose touches are not heard here.
    if (held || screenReaderEnabled || (!asked && !choosing)) return undefined;
    const timer = setTimeout(() => {
      setAsked(0);
      setChoosing(false);
    }, choosing ? browsing : inSight);
    return () => clearTimeout(timer);
  }, [asked, choosing, held, screenReaderEnabled]);
  // Only the clock: it was asked for, or there is nothing else to show.
  const alone = !shown && (!track || !covered);

  const [leaving, setLeaving] = useState(/** @type {{ byHand: boolean } | null} */ (null));
  const leaveByHand = () => setLeaving(before => before ?? { byHand: true });
  const seen = useSharedValue(0);
  const near = useSharedValue(shown ? 1 : 0);
  const lone = useSharedValue(alone ? 1 : 0);
  const dim = useSharedValue(0);
  const finish = useEffectEvent(() => onClosed(leaving?.byHand ?? true));
  const gone = Boolean(leaving);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (gone && !fades) scheduleOnRN(setOver, true);
    else seen.set(withTiming(gone ? 0 : 1, { duration: gone ? 280 : 620, easing: curves.easeOut }, () => { if (gone) scheduleOnRN(setOver, true); }));
  }, [fades, gone, seen]);
  useEffect(() => { if (over) finish(); }, [over]);
  useEffect(() => { near.set(withTiming(shown ? 1 : 0, { duration: shown ? 180 : 520, easing: curves.easeOut })); }, [near, shown]);
  // A touch is answered at once, and to rest it goes slowly. Without motion the clock is in one place or in the other.
  useEffect(() => { lone.set(withTiming(alone ? 1 : 0, { duration: reduceMotion ? 0 : alone ? 700 : 380, easing: alone ? curves.easeInOut : curves.easeOut })); }, [alone, lone, reduceMotion]);
  useEffect(() => { dim.set(withTiming(night && !shown && !choosing ? dimmed : 0, { duration: shown || choosing ? 240 : 4000 })); }, [choosing, dim, night, shown]);
  const { x, y } = drift(Math.floor(now / 60_000));
  const offset = useSharedValue({ x: 0, y: 0 });
  useEffect(() => { offset.set(withTiming({ x, y }, { duration: reduceMotion ? 0 : 1800, easing: curves.easeInOut })); }, [offset, reduceMotion, x, y]);
  const appearing = useAnimatedStyle(() => ({ opacity: seen.get() }));
  const wandering = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get().x }, { translateY: offset.get().y }] }));
  const dimming = useAnimatedStyle(() => ({ opacity: dim.get() }));
  const controls = useAnimatedStyle(() => ({ opacity: near.get() }));
  const buttons = useAnimatedStyle(() => ({ opacity: near.get(), transform: [{ scale: reduceMotion ? 1 : interpolate(near.get(), [0, 1], [.95, 1]) }] }));
  // The cover steps back for the buttons that take its place.
  const cover = useAnimatedStyle(() => ({ opacity: 1 - near.get(), transform: [{ scale: reduceMotion ? 1 : interpolate(near.get(), [0, 1], [1, .95]) }] }));
  const day = useAnimatedStyle(() => ({ opacity: (1 - near.get()) * (1 - lone.get()) }));
  const loneDay = useAnimatedStyle(() => ({ opacity: (1 - near.get()) * lone.get() }));
  // Gone before the clock grows over them.
  const beside = useAnimatedStyle(() => ({ opacity: interpolate(lone.get(), [0, .5], [1, 0], 'clamp') }));
  // Written once, at its largest, and drawn smaller where it is not alone.
  const { clock, lone: whole } = face;
  const told = useAnimatedStyle(() => {
    const away = 1 - lone.get();
    return { transform: [{ translateX: (clock.x - whole.x) * away }, { translateY: (clock.y - whole.y) * away }, { scale: 1 - (1 - clock.font / whole.font) * away }] };
  });

  // The one that came by itself goes by itself too, when the phone is lifted or unplugged.
  const lifted = auto && (!face.lying || charging === false);
  if (lifted && !leaving) setLeaving({ byHand: false });
  // Over the player, which is a window of its own, the key of Android for going back is heard there (PlayerModal).
  useImperativeHandle(ref, () => ({
    back() {
      if (gone) return false;
      if (choosing) setChoosing(false);
      else leaveByHand();
      return true;
    },
  }));
  const back = useEffectEvent(() => { if (choosing) setChoosing(false); else leaveByHand(); });
  useEffect(() => {
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => pressed.remove();
  }, []);

  const swipe = useReelPan(reel, { reach: width * .5, distance: swipeDistance, flick: swipeFlick });
  // The minute that is told may be older than the timer.
  const timer = sleepText(sleep, sleep?.mode === 'time' ? Math.max(now, sleep.endsAt - sleep.minutes * 60_000) : now);
  const short = charging === false && level !== null && level < (night ? lowest.night : lowest.day);
  const line = { date, charging, level, short, timer, tint };
  // While it is on the screen the phone does not show its own: at rest, its buttons are to say what they do.
  const rested = useLasting(!shown, 600);
  const withVolume = Boolean(track && volume && canSetVolume);
  const following = session.upNext[0];
  const next = following ? splitTitle(following.title).name : '';
  const arrow = Math.round(Math.min(52, face.keys.height * .4));
  const [name, by] = [27 * large, 19 * large];
  const written = { fontSize: name, lineHeight: name * 1.2 };
  const choose = () => setChoosing(true);
  return (
    <Animated.View accessibilityViewIsModal onAccessibilityEscape={leaveByHand} onMagicTap={track ? togglePlayback : undefined} testID="stand"
      onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)} pointerEvents={gone ? 'none' : 'auto'} style={[ui.over, appearing]}>
      <SystemBars light hidden={!gone} animated />
      {short ? null : <StayAwake />}
      <Glow track={track} lying={face.lying} covered={covered && !alone} />
      <GestureDetector gesture={swipe}>
        <View collapsable={false} style={StyleSheet.absoluteFill} {...unseen(choosing)}>
          {/* Anywhere there is no button: it brings the others out, and it puts them away. */}
          <Pressable accessible={false} onPress={() => setAsked(count => (count ? 0 : 1))} style={StyleSheet.absoluteFill} />
          <Animated.View pointerEvents="box-none" style={[at({ x: side.left, y: side.top, ...room }), wandering]}>
            {track && covered ? <Animated.View pointerEvents="none" style={[at(face.cover), cover]}>
              {reel.songs.map(song => (
                <Passing key={song.key} song={song} place={reel.place} step={face.cover.width * .4} fade={1}>
                  <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(durations.emphasis)}>
                    <PlayerArtwork track={song.track} size={face.cover.width} coverRef={undefined} camera={camera} playing={Boolean(status.playing)} living={song.current} />
                  </Animated.View>
                </Passing>
              ))}
            </Animated.View> : null}
            <Animated.View pointerEvents="none" {...unseen(shown || alone)} style={[at(face.day), day]}><DayLine {...line} /></Animated.View>
            <Animated.View pointerEvents="none" {...unseen(!alone)} style={[at({ x: 0, y: whole.day, width: room.width, height: 24 }), loneDay]}><DayLine {...line} /></Animated.View>
            <Animated.View pointerEvents="none" style={[at({ x: 0, y: whole.y - whole.font * figure / 2, width: room.width, height: whole.font * figure }), ui.centred, told]}>
              <Clock date={date} font={whole.font} tint={tint} still={night || reduceMotion} />
            </Animated.View>
            {track ? <Animated.View pointerEvents="none" {...unseen(alone)} style={[at(face.words), beside]}>
              <View style={ui.grow}>
                {reel.songs.map(({ track: other, ...song }) => (
                  <Passing key={song.key} song={song} place={reel.place} step={110} fade={1.7} style={ui.words}>
                    <FitText key={face.words.lines} accessibilityRole="header" numberOfLines={face.words.lines} adjustsFontSizeToFit minimumFontScale={.75} maxFontSizeMultiplier={growth}
                      style={[ui.name, written, { color: color.ink }]}>{splitTitle(other.title).name}</FitText>
                    <Text accessibilityLiveRegion={face.lying && notice ? 'polite' : 'none'} numberOfLines={1} adjustsFontSizeToFit={Boolean(face.lying && notice)} minimumFontScale={.75} maxFontSizeMultiplier={growth}
                      style={[ui.by, { fontSize: by, lineHeight: by * 1.32, color: face.lying && notice ? color.accent : color.soft }]}>{(face.lying && notice) || other.artist || ''}</Text>
                  </Passing>
                ))}
              </View>
              {face.lying ? null : <FitText accessibilityLiveRegion={notice ? 'polite' : 'none'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} maxFontSizeMultiplier={growth}
                style={[ui.next, { color: notice ? color.accent : color.faint }]}>{notice || (next && `Después: ${next}`)}</FitText>}
            </Animated.View> : null}
            {track ? <Animated.View pointerEvents={shown ? 'box-none' : 'none'} {...unseen(!shown)} style={[at(face.panel), ui.panel, buttons]}>
              <Panel audio={audio} frame={face.panel} lying={face.lying} saved={saved} editable={editable} covered={covered} timer={timer} onSave={onSave} onMusic={choose}
                onCovered={() => { onCovered(!covered); setAsked(0); }} />
            </Animated.View> : null}
            <Animated.View pointerEvents={alone ? 'none' : 'box-none'} {...unseen(alone)} style={[at(face.keys), ui.keys, beside]}>
              {track ? <>
                <StandKey label="Canción anterior" onPress={() => skip(-1)} style={ui.side}><Ionicons accessible={false} name="play-back" size={arrow} color={color.ink} /></StandKey>
                <PlayKey audio={audio} height={face.keys.height} wide={face.lying || large > 1} tone={tint} night={night} resting={!shown} />
                <StandKey label="Canción siguiente" hint={next ? `Después: ${next}` : undefined} disabled={!canNext} onPress={() => skip(1)} style={ui.side}>
                  <Ionicons accessible={false} name="play-forward" size={arrow} color={color.ink} />
                  {face.lying && next ? <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[ui.following, { color: color.soft }]}>{next}</Text> : null}
                </StandKey>
              </> : <StandKey label="Elegir qué escuchar" hint="Tus favoritos y tus playlists" onPress={choose} style={ui.start}>
                <Ionicons accessible={false} name="albums" size={30} color={color.ink} />
                <Text maxFontSizeMultiplier={growth} style={[ui.sourceTitle, { color: color.ink }]}>Tu música</Text>
              </StandKey>}
            </Animated.View>
            <Animated.View pointerEvents={shown ? 'box-none' : 'none'} {...unseen(!shown)} style={[at(face.top), ui.top, controls]}>
              <View pointerEvents="box-none" style={ui.grow}>
                {withVolume ? rested ? null : <VolumeControl large volume={volume} onPreview={audio.previewVolume} /> : <DayLine {...line} timer={null} start />}
              </View>
              <Disc size={touch.min} label="Cerrar el modo coche y mesilla" onPress={() => { selection(); leaveByHand(); }}><Ionicons accessible={false} name="close" size={24} color={color.ink} /></Disc>
            </Animated.View>
          </Animated.View>
        </View>
      </GestureDetector>
      {choosing ? <Music sources={sources} side={side} onClose={() => { setChoosing(false); setAsked(0); }} /> : null}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.dark, dimming]} />
    </Animated.View>
  );
}

/**
 * Modo coche y mesilla, over the whole app: a phone in the holder of a car or by the bed is the same thing, a clock with what sounds and
 * keys that are found without looking. The clock, the cover, the song and three huge keys are always there, in the same place, and a sideways
 * swipe changes the song too. A touch anywhere else brings the other buttons out where the cover is, and they leave by themselves. The
 * listener may want to see only the clock: then the first touch only brings the rest. The screen stays on; at night it gives half the light,
 * and each minute everything moves a little, so that nothing marks it.
 *
 * `auto` is whether it came by itself (useNightstand): then it also goes when the phone is lifted or unplugged. `covered` is whether more than
 * the clock is wanted, `sources` what "Tu música" offers and `volume` the level of the app, when the player has it (VolumeSlider.js). `onClosed`
 * is told, once it has gone, if it was by hand; without `fades` it stays where it is, still, for the player to come out over it. `ref` has
 * `back`, which goes one step back and says whether there was one.
 * @param {{ ref?: React.Ref<{ back: () => boolean }>, audio: any, auto: boolean, fades: boolean, covered: boolean, saved: boolean, editable: boolean, sources: any[], volume: any, onSave: (track: any) => void, onCovered: (covered: boolean) => void, onClosed: (byHand: boolean) => void }} props
 */
export function StandMode(props) {
  const { track } = props.audio;
  const { theme } = usePictureTheme({ enabled: true, keep: true, ...(track ? artworkTone(track) : { urls: [] }) });
  return <FolioTheme.Provider value={theme}><Face {...props} /></FolioTheme.Provider>;
}

const ui = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, zIndex: 7, overflow: 'hidden', backgroundColor: black },
  dark: { backgroundColor: black },
  clip: { overflow: 'hidden' },
  grow: { flex: 1 },
  oversize: { transform: [{ scale: 1.2 }] },
  centred: { alignItems: 'center', justifyContent: 'center' },
  // Written from left to right also where the rest is not.
  clock: { flexDirection: 'row', direction: 'ltr' },
  day: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  dayStart: { justifyContent: 'flex-start' },
  dayText: { ...type.subhead, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dayName: { flexShrink: 1 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { alignItems: 'center', justifyContent: 'center' },
  name: { fontWeight: '800', letterSpacing: -.5, textAlign: 'center' },
  by: { fontWeight: '600', textAlign: 'center' },
  next: { fontSize: 15, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  key: { alignItems: 'center', justifyContent: 'center', borderRadius: 26, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  keys: { flexDirection: 'row', gap: apart },
  side: { flex: 1, gap: 2, paddingHorizontal: spacing.md },
  play: { flex: 1.5 },
  whole: { flex: 1 },
  start: { flex: 1, flexDirection: 'row', gap: spacing.md },
  following: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
  told: { position: 'absolute', left: 16, right: 16, top: 0, bottom: 13, justifyContent: 'flex-end', gap: 5 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  timesWide: { flex: 1, alignItems: 'center', paddingTop: 5, paddingHorizontal: 4 },
  time: { fontSize: 15, lineHeight: 19, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timeWide: { fontSize: 18, lineHeight: 23 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  done: { ...StyleSheet.absoluteFill, borderRadius: 3 },
  live: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6 },
  liveDot: { width: 9, height: 9, borderRadius: 5, marginBottom: 5 },
  panel: { gap: apart },
  row: { flex: 1, flexDirection: 'row', gap: apart },
  option: { gap: 3, paddingHorizontal: spacing.xs, borderRadius: 22 },
  optionText: { fontWeight: '700', textAlign: 'center' },
  mirrored: { transform: [{ scaleX: -1 }] },
  music: { backgroundColor: black, gap: spacing.md },
  musicHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  musicTitle: { fontFamily: fonts.display, fontSize: 38, lineHeight: 46 },
  back: { width: 60, height: 60, borderRadius: 30 },
  rows: { gap: 10 },
  source: { flexDirection: 'row', justifyContent: 'flex-start', gap: spacing.lg, minHeight: 84, paddingHorizontal: spacing.md, paddingEnd: spacing.xl },
  sourceIcon: { width: 60, height: 60, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  sourceTitle: { fontSize: 21, lineHeight: 27, fontWeight: '700' },
  sourceDetail: { fontSize: 16, lineHeight: 21, fontWeight: '500' },
});
