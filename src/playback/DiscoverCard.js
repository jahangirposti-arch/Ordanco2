import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { splitTitle } from '../catalog/cleanTitle.js';
import { artworkTone, pictureSource } from '../components/Artwork.js';
import { BeatingFavorite } from '../components/BeatingFavorite.js';
import { ActionButton } from '../components/Controls.js';
import { Disc } from '../components/Disc.js';
import { FitText } from '../components/FitText.js';
import { PulseSkeleton, useLasting } from '../components/motion.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { immersiveCoverHeight } from '../theme/layout.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, blur, curves, durations, spacing, springs, touch, type } from '../theme/tokens.js';
import { CoverVeil, ImmersiveCover, PlayerArtwork, useCoverCamera } from './PlayerArtwork.js';
import { loneSong } from './reelPlace.js';

const reasons = { chorus: 'Desde el estribillo', replayed: 'Desde lo más repetido', middle: '' };
const cream = '#F6F2EB';
const heart = 104;
// A song that is on its way for longer than this says so.
const slow = 1600;
const report = 260;
// A finger that goes farther than this is going to the next song, however quick it is.
const steady = 14;

/** The heart that comes out where the cover was touched twice. */
function Burst({ x, y, tilt, onGone }) {
  const { reduceMotion } = useFolioTheme();
  const size = useSharedValue(reduceMotion ? 1 : .3);
  const seen = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) size.set(withSequence(withSpring(1, springs.hop), withDelay(durations.press, withTiming(1.5, { duration: durations.emphasis, easing: curves.easeOut }))));
    seen.set(withSequence(withTiming(1, { duration: durations.press }), withDelay(480, withTiming(0, { duration: durations.emphasis }, () => { scheduleOnRN(onGone); }))));
  }, [onGone, reduceMotion, seen, size]);
  const beating = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ rotate: `${tilt}deg` }, { scale: size.get() }] }));
  return (
    <Animated.View pointerEvents="none" style={[ui.burst, { left: x - heart / 2, top: y - heart / 2 }, beating]}>
      <Ionicons accessible={false} name="heart" size={heart} color={cream} style={ui.shadow} />
    </Animated.View>
  );
}

/** How far the song is in what is heard of it. It moves with what the player says, four times a second, without drawing the page again. */
function ClipBar({ previews, current, loading }) {
  const { color } = useFolioTheme();
  const done = useSharedValue(0);
  useEffect(() => {
    done.set(0);
    if (!current) return undefined;
    return previews.watch(share => done.set(share < done.get() ? share : withTiming(share, { duration: report, easing: curves.linear })));
  }, [current, done, previews]);
  const filled = useAnimatedStyle(() => ({ transform: [{ translateX: `${(done.get() - 1) * 100}%` }] }));
  const track = <View style={[ui.track, { backgroundColor: alpha(color.ink, .24) }]}><Animated.View style={[ui.fill, { backgroundColor: color.ink }, filled]} /></View>;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{loading ? <PulseSkeleton>{track}</PulseSkeleton> : track}</View>;
}

/** The cover out of focus under everything, in the colour of the page, as in the player. */
function Backdrop({ track, lying }) {
  const { color, solidSurfaces, ambient, reduceMotion } = useFolioTheme();
  const source = solidSurfaces || ambient === false ? null : pictureSource(track, 120);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.clip]}>
      {source ? <Image accessible={false} source={source} contentFit="cover" cachePolicy="memory-disk" blurRadius={Platform.OS === 'ios' ? blur.ambientIOS : blur.ambientAndroid}
        transition={reduceMotion ? 0 : 300} style={[StyleSheet.absoluteFill, ui.oversize]} /> : null}
      <LinearGradient colors={(lying ? [.42, .56, .78] : [.7, .74, .86]).map(value => alpha(color.paper, value))} locations={[0, .5, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** The framed cover of a page that lies down, alive while its song sounds. */
function FramedCover({ track, size, playing }) {
  const { reduceMotion, livingCovers } = useFolioTheme();
  const camera = useCoverCamera(playing && !reduceMotion && livingCovers !== false);
  return <PlayerArtwork track={track} size={size} coverRef={undefined} camera={camera} playing={playing} />;
}

/** What the page says of the song: why it starts where it does, or what is wrong. */
function noteOf({ mine, because, slowly }) {
  if (mine?.stage === 'failed') return 'No se puede escuchar ahora';
  if (slowly) return 'Cargando…';
  if (mine?.whole) return 'Canción entera';
  if (because) return `Porque te gusta «${splitTitle(because).name}»`;
  return mine?.clip ? reasons[mine.clip.from] : '';
}

function Page({ card: { track, because }, index, size: { width, height }, scroll, current, first, last, saved, editable, hint, steps, previews, does }) {
  const { color, styles, reduceMotion, screenReaderEnabled } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const heard = useSyncExternalStore(previews.subscribe, previews.get, previews.get);
  const mine = current && heard.id === track.id ? heard : null;
  const sounding = mine?.stage === 'ready' && !mine.paused;
  const loading = current && (mine?.stage === 'loading' || Boolean(mine?.waiting));
  const stopped = Boolean(mine) && (mine.stage === 'over' || (mine.paused && mine.stage !== 'failed'));
  const slowly = useLasting(loading, slow);
  const note = noteOf({ mine, because, slowly });
  const { name, note: version } = splitTitle(track.title);
  const lying = width > height;

  const [bursts, setBursts] = useState(/** @type {{ key: number, x: number, y: number, tilt: number }[]} */ ([]));
  const forget = useCallback(() => setBursts(list => list.slice(1)), []);
  const love = useCallback((x, y) => {
    setBursts(list => [...list, { key: (list.at(-1)?.key ?? 0) + 1, x, y, tilt: Math.round((x / width - .5) * 40) }]);
    does.love(track);
  }, [does, track, width]);
  const taps = useMemo(() => Gesture.Exclusive(
    Gesture.Tap().numberOfTaps(2).maxDelay(260).maxDistance(steady).onEnd((event, done) => { if (done) scheduleOnRN(love, event.x, event.y); }),
    Gesture.Tap().maxDuration(320).maxDistance(steady).onEnd((_, done) => { if (done) scheduleOnRN(does.toggle); }),
  ), [does, love]);

  // The next song comes over this one, which stays a little behind.
  const behind = useAnimatedStyle(() => ({ transform: [{ translateY: reduceMotion ? 0 : Math.max(0, scroll.get() - index * height) * .38 }] }));
  const coverHeight = immersiveCoverHeight(window.width, window.height, insets.bottom);
  const still = useSharedValue(0);
  const alone = useMemo(() => loneSong(track), [track]);
  const side = Math.round(Math.min(height - insets.top - insets.bottom - spacing.xxxl * (height > 520 ? 3 : 1), width * .42, 560));
  const short = height < 700;
  // Lying down, a phone has no height over the cover for the button that closes: it goes beside it.
  const beside = height < 520 ? spacing.md + touch.min + spacing.md : spacing.xxxl;

  const words = (
    <View pointerEvents="box-none" style={lying ? [ui.words, ui.wordsLying] : ui.words}>
      <View pointerEvents="none" style={ui.noteRow}>
        {note ? <Animated.Text key={note} entering={FadeIn.duration(durations.base)} accessibilityLiveRegion={mine?.stage === 'failed' ? 'polite' : 'none'} numberOfLines={1}
          style={[ui.note, { color: color.accent }]}>{note}</Animated.Text> : null}
      </View>
      <View pointerEvents="none">
        <FitText accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.62} style={[ui.title, (short || lying) && ui.titleShort, lying && height > 640 && ui.titleWide, { color: color.ink }]}>{name}</FitText>
        {version ? <Text numberOfLines={1} style={[ui.version, { color: color.soft }]}>{version}</Text> : null}
      </View>
      {track.artist ? <Pressable accessibilityRole={track.creatorId ? 'button' : 'text'} accessibilityLabel={track.creatorId ? `Ver artista ${track.artist}` : track.artist}
        disabled={!track.creatorId} hitSlop={{ top: 6, bottom: 8, left: 8, right: 24 }} onPress={() => does.artist(track)} style={({ pressed }) => [ui.artist, pressed && styles.pressed]}>
        <Text numberOfLines={1} style={[ui.artistName, { color: alpha(color.ink, .84) }]}>{track.artist}</Text>
      </Pressable> : null}
      <ClipBar previews={previews} current={Boolean(mine)} loading={loading} />
      <View pointerEvents="box-none" style={ui.actions}>
        <ActionButton strong icon="play" hug={lying} disabled={mine?.stage === 'failed'} onPress={() => does.listen(track)} style={[ui.listen, !lying && ui.wide]}>
          {mine?.whole ? 'Abrir en el reproductor' : 'Escuchar entera'}
        </ActionButton>
        <Disc size={disc} label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} selected={saved} disabled={!editable} onPress={() => does.favorite(track)}>
          <BeatingFavorite saved={saved} tint={saved ? color.accent : color.ink} size={22} />
        </Disc>
        <Disc size={disc} label="Añadir a una playlist" disabled={!editable} onPress={() => does.add(track)}>
          <Ionicons accessible={false} name="add" size={27} color={color.ink} />
        </Disc>
      </View>
      {hint && !lying ? <Animated.View entering={FadeIn.delay(900).duration(durations.emphasis)} exiting={FadeOut.duration(durations.fast)} pointerEvents="none" style={ui.hint}>
        <Ionicons accessible={false} name="chevron-up" size={16} color={color.soft} />
        <Text style={[ui.hintText, { color: color.soft }]}>Desliza para la siguiente. Toca dos veces si te gusta.</Text>
      </Animated.View> : null}
    </View>
  );

  return (
    <View style={[ui.card, { width, height, backgroundColor: color.paper }]}>
      <Animated.View style={[StyleSheet.absoluteFill, behind]}>
        <Backdrop track={track} lying={lying} />
        {lying ? null : <>
          <View pointerEvents="none" style={[ui.cover, { height: coverHeight }]}>
            <ImmersiveCover songs={alone} place={still} playing={sounding} />
            <CoverVeil tone={color.paper} style={StyleSheet.absoluteFill} />
          </View>
          <LinearGradient pointerEvents="none" colors={[1, .74, .84].map(value => alpha(color.paper, value))} locations={[0, .4, 1]} style={[ui.cover, { top: coverHeight - 1, bottom: 0 }]} />
        </>}
      </Animated.View>
      <GestureDetector gesture={taps} touchAction="pan-y">
        <View collapsable={false} accessible={screenReaderEnabled} accessibilityLabel={`${track.title}${track.artist ? `, de ${track.artist}` : ''}`}
          accessibilityHint={stopped ? 'Actívalo para seguir escuchando' : 'Actívalo para pausar'} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => does.toggle()} style={StyleSheet.absoluteFill} />
      </GestureDetector>
      <View pointerEvents="box-none" style={[ui.page, { paddingTop: insets.top + spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md, paddingStart: insets.left + (lying ? beside : 20), paddingEnd: insets.right + (lying ? spacing.xxxl : 20) }, lying && ui.pageLying]}>
        {lying ? <View pointerEvents="none"><FramedCover track={track} size={side} playing={sounding} /></View> : null}
        {words}
        {steps ? <View pointerEvents="box-none" style={[ui.steps, !lying && { bottom: '42%' }]}>
          <Disc size={touch.min} label="Canción anterior" disabled={first} onPress={() => does.step(-1)}><Ionicons accessible={false} name="chevron-up" size={22} color={color.ink} /></Disc>
          <Disc size={touch.min} label="Canción siguiente" disabled={last} onPress={() => does.step(1)}><Ionicons accessible={false} name="chevron-down" size={22} color={color.ink} /></Disc>
        </View> : null}
      </View>
      {stopped ? <Animated.View entering={FadeIn.duration(durations.fast)} exiting={FadeOut.duration(durations.fast)} pointerEvents="none"
        style={[ui.stopped, lying ? { left: insets.left + beside, width: side } : { right: 0, height: coverHeight }]}>
        <View style={ui.play}><Ionicons accessible={false} name="play" size={38} color={cream} style={ui.playIcon} /></View>
      </Animated.View> : null}
      {bursts.map(({ key, x, y, tilt }) => <Burst key={key} x={x} y={y} tilt={tilt} onGone={forget} />)}
    </View>
  );
}

/**
 * One song of Descubrir, filling the screen: its cover from edge to edge and alive while it sounds, everything in its colours, and what
 * can be done with it within reach of the thumb. One touch on it pauses, two save it. `scroll` is where the feed is, `size` that of
 * the page, `current` whether it is the one that sounds, and `steps` whether there are buttons to go from one to another.
 */
export const DiscoverCard = React.memo(function DiscoverCard(props) {
  const { theme } = usePictureTheme({ enabled: true, ...artworkTone(props.card.track) });
  return <FolioTheme.Provider value={theme}><Page {...props} /></FolioTheme.Provider>;
});

const disc = 48;
const ui = StyleSheet.create({
  card: { overflow: 'hidden' },
  clip: { overflow: 'hidden' },
  // The edges of the blur, which are see-through, stay out of sight.
  oversize: { transform: [{ scale: 1.2 }] },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  page: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  pageLying: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xxxl },
  words: { gap: spacing.sm },
  wordsLying: { flex: 1, maxWidth: 560 },
  noteRow: { minHeight: 18, justifyContent: 'flex-end' },
  note: { ...type.overline, lineHeight: 18 },
  title: { ...type.display, includeFontPadding: false },
  titleShort: { fontSize: 32, lineHeight: 36 },
  titleWide: { fontSize: 56, lineHeight: 60, letterSpacing: -1 },
  version: { ...type.subhead, marginTop: 2 },
  artist: { alignSelf: 'flex-start', maxWidth: '100%', marginBottom: spacing.xs },
  artistName: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { width: '100%', height: '100%', borderRadius: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  listen: { minHeight: disc, justifyContent: 'center', alignSelf: 'center' },
  wide: { flex: 1 },
  steps: { position: 'absolute', end: spacing.lg, gap: spacing.sm },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing.xs },
  hintText: { ...type.footnote },
  stopped: { position: 'absolute', top: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  play: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, .42)' },
  playIcon: { marginStart: 5 },
  burst: { position: 'absolute', width: heart, height: heart, alignItems: 'center', justifyContent: 'center' },
  shadow: { textShadowColor: 'rgba(0, 0, 0, .4)', textShadowRadius: 24, textShadowOffset: { width: 0, height: 6 } },
});
