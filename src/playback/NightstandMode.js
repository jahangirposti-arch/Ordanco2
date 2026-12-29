import React, { useEffect, useEffectEvent, useState } from 'react';
import { AppState, BackHandler, Platform, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { splitTitle } from '../catalog/cleanTitle.js';
import { artworkTone, pictureSource } from '../components/Artwork.js';
import { Disc } from '../components/Disc.js';
import { selection } from '../components/haptics.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { letterColors } from '../theme/coverTone.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { blur, curves, fonts, spacing, touch, type } from '../theme/tokens.js';
import { LoadingRing, usePlaybackNotice } from './LoadingRing.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { PlayerArtwork, useCoverCamera } from './PlayerArtwork.js';
import { sleepText } from './PlayerTools.js';
import { clockParts, drift, isNight, nextSleep, nightFace } from './nightClock.js';
import { useBattery } from './useBattery.js';

const black = '#000000';
// The controls stay this long after a touch, and at night the light goes down once they are gone.
const inSight = 6000;
const dimmed = .5;
// Off the charger, the screen is not kept on any longer below this.
const low = .2;
const key = 52;
const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });

/** "Martes 29 de diciembre". */
function dayLine(date) {
  const line = dayFormat.format(date).replace(',', '');
  return line[0].toUpperCase() + line.slice(1);
}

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
  return [...value].map((figure, at) => (
    <Animated.Text key={`${at}${figure}`} entering={reduceMotion ? undefined : FadeIn.duration(900)} allowFontScaling={false} style={style}>{figure}</Animated.Text>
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
  const figure = { fontFamily: fonts.display, fontSize: font, lineHeight: Math.round(font * 1.3), marginTop: -Math.round(font * .25), marginBottom: -Math.round(font * .29), color: color.ink, includeFontPadding: false };
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={`Son las ${hours}:${minutes}`} style={ui.clock}>
      <Figures value={hours} style={figure} />
      <Animated.View style={breathing}><Text allowFontScaling={false} style={[figure, { transform: [{ translateY: -font * .12 }] }]}>:</Text></Animated.View>
      <Figures value={minutes} style={[figure, { color: tint }]} />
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

function Face({ audio, auto, covered, onCovered, onClosed }) {
  const { color, reduceMotion, livingCovers, screenReaderEnabled, pictureColors } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { track, status, sleep, playIcon, playLabel, canNext, skip, togglePlayback, setSleepTimer } = audio;
  const now = useMinute();
  const date = new Date(now);
  const night = isNight(date.getHours());
  const { charging, level } = useBattery(true);
  const notice = usePlaybackNotice(audio);
  const withCover = covered && Boolean(track);
  const side = { top: Math.max(insets.top, spacing.lg), bottom: Math.max(insets.bottom, spacing.lg), left: Math.max(insets.left, spacing.lg) + spacing.sm, right: Math.max(insets.right, spacing.lg) + spacing.sm };
  const { lying, cover, font, gap } = nightFace({ width: width - side.left - side.right, height: height - side.top - side.bottom, covered: withCover });
  const tint = pictureColors ? letterColors(pictureColors.main, pictureColors.second, black).bright : color.accent;
  const camera = useCoverCamera(Boolean(status.playing) && !reduceMotion && livingCovers !== false && !night);

  // They are there when it opens, for one to know they exist.
  const [asked, setAsked] = useState(1);
  const shown = asked > 0 || screenReaderEnabled;
  useEffect(() => {
    if (!asked) return undefined;
    const timer = setTimeout(setAsked, inSight, 0);
    return () => clearTimeout(timer);
  }, [asked]);
  const touched = () => setAsked(count => count + 1);
  const does = action => () => {
    selection();
    touched();
    action();
  };

  const [leaving, setLeaving] = useState(/** @type {{ byHand: boolean } | null} */ (null));
  const seen = useSharedValue(0);
  const near = useSharedValue(1);
  const dim = useSharedValue(0);
  const finish = useEffectEvent(() => onClosed(leaving?.byHand ?? true));
  const gone = Boolean(leaving);
  const [over, setOver] = useState(false);
  useEffect(() => {
    seen.set(withTiming(gone ? 0 : 1, { duration: gone ? 280 : 620, easing: curves.easeOut }, () => { if (gone) scheduleOnRN(setOver, true); }));
  }, [gone, seen]);
  useEffect(() => { if (over) finish(); }, [over]);
  useEffect(() => { near.set(withTiming(shown ? 1 : 0, { duration: shown ? 180 : 520, easing: curves.easeOut })); }, [near, shown]);
  useEffect(() => { dim.set(withTiming(night && !shown ? dimmed : 0, { duration: shown ? 240 : 4000 })); }, [dim, night, shown]);
  const { x, y } = drift(Math.floor(now / 60_000));
  const offset = useSharedValue({ x: 0, y: 0 });
  useEffect(() => { offset.set(withTiming({ x, y }, { duration: reduceMotion ? 0 : 1800, easing: curves.easeInOut })); }, [offset, reduceMotion, x, y]);
  const appearing = useAnimatedStyle(() => ({ opacity: seen.get() }));
  const wandering = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get().x }, { translateY: offset.get().y }] }));
  const controls = useAnimatedStyle(() => ({ opacity: near.get() }));
  const words = useAnimatedStyle(() => ({ opacity: 1 - near.get() }));
  const dimming = useAnimatedStyle(() => ({ opacity: dim.get() }));

  // The one that came by itself goes by itself too, when the phone is lifted or unplugged.
  const lifted = auto && (!lying || charging === false);
  if (lifted && !leaving) setLeaving({ byHand: false });
  const leave = useEffectEvent(() => setLeaving(before => before ?? { byHand: true }));
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => back.remove();
  }, []);

  // The minute that is told may be older than the timer.
  const timer = sleepText(sleep, sleep?.mode === 'time' ? Math.max(now, sleep.endsAt - sleep.minutes * 60_000) : now);
  const hide = { accessibilityElementsHidden: !shown, importantForAccessibility: shown ? /** @type {const} */ ('auto') : /** @type {const} */ ('no-hide-descendants') };
  const icon = (name, size = 24) => <Ionicons accessible={false} name={name} size={size} color={color.ink} />;
  return (
    <Animated.View accessibilityViewIsModal onAccessibilityEscape={() => setLeaving(before => before ?? { byHand: true })} onMagicTap={track ? togglePlayback : undefined} testID="nightstand"
      pointerEvents={gone ? 'none' : 'auto'} style={[ui.over, appearing]}>
      <StatusBar hidden />
      {charging === false && level !== null && level < low ? null : <StayAwake />}
      <Glow track={track} lying={lying} covered={withCover} />
      <Pressable accessible={false} onPress={() => setAsked(count => (count ? 0 : 1))} style={StyleSheet.absoluteFill} />
      <Animated.View pointerEvents="box-none" style={[ui.page, { paddingTop: side.top, paddingBottom: side.bottom, paddingLeft: side.left, paddingRight: side.right, gap }, lying && ui.lying, wandering]}>
        {withCover ? <View pointerEvents="none"><PlayerArtwork track={track} size={cover} coverRef={undefined} camera={camera} playing={Boolean(status.playing)} /></View> : null}
        <View pointerEvents="box-none" style={[ui.column, !withCover && ui.alone]}>
          <View pointerEvents="none" style={ui.day}>
            <Text maxFontSizeMultiplier={1.2} style={[ui.dayText, { color: color.soft }]}>{dayLine(date)}</Text>
            {level === null ? null : <View accessible accessibilityLabel={`Batería al ${Math.round(level * 100)} por ciento${charging ? ', cargando' : ''}`} style={ui.battery}>
              {charging ? <Ionicons accessible={false} name="flash" size={13} color={tint} /> : null}
              <Text maxFontSizeMultiplier={1.2} style={[ui.dayText, ui.level, { color: charging === false && level < low ? color.danger : color.soft }]}>{Math.round(level * 100)} %</Text>
            </View>}
          </View>
          <View pointerEvents="none"><Clock date={date} font={font} tint={tint} still={night || reduceMotion} /></View>
          {track ? <View pointerEvents="box-none" style={[ui.foot, !withCover && ui.footAlone]}>
            <Animated.View pointerEvents="none" accessibilityElementsHidden={shown} importantForAccessibility={shown ? 'no-hide-descendants' : 'auto'} style={[ui.song, !withCover && ui.alone, words]}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[ui.title, { color: color.ink }]}>{splitTitle(track.title).name}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[ui.artist, { color: notice ? color.accent : color.soft }]}>{notice || track.artist || ''}</Text>
            </Animated.View>
            <Animated.View pointerEvents={shown ? 'box-none' : 'none'} {...hide} style={[ui.keys, controls]}>
              <Disc size={key} label="Canción anterior" onPress={does(() => skip(-1))}>{icon('play-back')}</Disc>
              <Disc size={key} label={playLabel} onPress={does(togglePlayback)} style={{ backgroundColor: color.ink }}>
                <LoadingRing active={status.isBuffering} size={key} width={3} tint={color.paper} />
                <PlaybackIcon filled name={playIcon} size={28} color={black} />
              </Disc>
              <Disc size={key} label="Canción siguiente" disabled={!canNext} onPress={does(() => skip(1))}>{icon('play-forward')}</Disc>
              <Disc size={key} label={timer ? `Temporizador: ${timer}` : 'Temporizador de apagado'} selected={Boolean(sleep)} onPress={does(() => setSleepTimer(nextSleep(sleep)))} style={timer && ui.wide}>
                {icon(sleep ? 'moon' : 'moon-outline', 22)}
                {timer ? <Text allowFontScaling={false} style={[ui.timer, { color: color.ink }]}>{timer}</Text> : null}
              </Disc>
              <Disc size={key} label={covered ? 'Ver solo el reloj' : 'Ver también la portada'} onPress={does(() => onCovered(!covered))}>{icon(covered ? 'time-outline' : 'image-outline')}</Disc>
            </Animated.View>
          </View> : null}
        </View>
      </Animated.View>
      <Animated.View pointerEvents={shown ? 'box-none' : 'none'} {...hide} style={[ui.close, { top: side.top - spacing.sm, right: side.right - spacing.sm }, controls]}>
        <Disc size={touch.min} label="Cerrar el modo mesilla" onPress={() => { selection(); setLeaving(before => before ?? { byHand: true }); }}>{icon('close')}</Disc>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.dark, dimming]} />
    </Animated.View>
  );
}

/**
 * Modo mesilla, over the whole app: the phone left on its side by the bed becomes a clock, with the cover of what sounds and in its
 * colours. A touch brings out what the music needs, a timer to fall asleep with, and whether the cover is there; without one there is only
 * the time. At night it gives half the light, and each minute everything moves a little, so that nothing marks the screen.
 *
 * `auto` is whether it came by itself (useNightstand): then it also goes when the phone is lifted or unplugged. `covered` is whether the
 * cover is wanted, and `onClosed` is told, once it has gone, if it was by hand.
 */
export function NightstandMode(props) {
  const { track } = props.audio;
  const { theme } = usePictureTheme({ enabled: true, keep: true, ...(track ? artworkTone(track) : { urls: [] }) });
  return <FolioTheme.Provider value={theme}><Face {...props} /></FolioTheme.Provider>;
}

const ui = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, zIndex: 7, overflow: 'hidden', backgroundColor: black },
  dark: { backgroundColor: black },
  clip: { overflow: 'hidden' },
  oversize: { transform: [{ scale: 1.2 }] },
  page: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  lying: { flexDirection: 'row' },
  column: { gap: spacing.md, justifyContent: 'center' },
  alone: { alignItems: 'center' },
  day: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 22 },
  dayText: { ...type.headline, fontVariant: ['tabular-nums'] },
  battery: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  level: { fontWeight: '500' },
  // Written from left to right also where the rest is not.
  clock: { flexDirection: 'row', direction: 'ltr' },
  foot: { height: 56, marginTop: spacing.xs, justifyContent: 'center' },
  footAlone: { alignItems: 'center' },
  song: { position: 'absolute', start: 0, end: 0 },
  title: { ...type.title3 },
  artist: { ...type.callout, marginTop: 2 },
  keys: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wide: { paddingHorizontal: spacing.md, gap: 6 },
  timer: { ...type.subhead, fontWeight: '600', fontVariant: ['tabular-nums'] },
  close: { position: 'absolute' },
});
