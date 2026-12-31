import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { scheduleOnRN } from 'react-native-worklets';
import { covering } from '../app/covering.js';
import { SystemBars } from '../components/SystemBars.js';
import { artworkTone, pictureSource } from '../components/Artwork.js';
import { ActionButton, GlassButton } from '../components/Controls.js';
import { GlideGradient, glide } from '../components/glide.js';
import { selection, success } from '../components/haptics.js';
import { usePane } from '../components/ImmersivePage.js';
import { PictureShade } from '../components/PictureShade.js';
import { FolioTheme, GlassPressable, useFolioTheme } from '../theme/appearance.js';
import { modalOrientations } from '../theme/layout.js';
import { OnDark } from '../theme/OnDark.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { heroColor } from '../theme/styles.js';
import { alpha, spacing, touch } from '../theme/tokens.js';
import { Big, Kicker, RecapPage, useRecap } from './RecapPages.js';
import { fitting } from './recapFigures.js';
import { posterSize, RecapPoster } from './RecapPoster.js';

// How much of an upright screen the picture of a chapter takes, and of one on its side.
const pictured = { tall: .56, wide: .6 };
// On its side a phone has no height for a foot of its own: the way on goes beside the way out.
const lowScreen = 500;
const acrossPage = { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } };

/**
 * What is behind the words of a chapter: its picture, dissolving into the page, or the light of it alone. It comes and goes with the
 * finger, and once its page goes up over the picture (`lifts`) the picture is left behind.
 */
function Backdrop({ position, offset, lifts, picture, light, moving, roomy, width, height }) {
  const { color, reduceMotion } = useFolioTheme();
  const place = roomy ? { width: Math.round(width * pictured.wide), height } : { width, height: Math.round(height * pictured.tall) };
  const shown = useAnimatedStyle(() => {
    const away = Math.min(1, Math.abs(offset.get() - position));
    return { opacity: 1 - away, transform: [{ scale: reduceMotion ? 1 : 1 + away * .08 }] };
  });
  const under = useAnimatedStyle(() => ({ opacity: interpolate(lifts.get()[position] ?? 0, [0, place.height * .3], [0, .86], Extrapolation.CLAMP) }));
  return (
    // Android fades each layer on its own unless it is told to fade them as one.
    <Animated.View pointerEvents="none" needsOffscreenAlphaCompositing accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, shown]}>
      {picture ? <View style={[ui.picture, place]}>
        {picture(place, moving)}
        {roomy ? <GlideGradient key="across" {...acrossPage} colors={[color.paper, alpha(color.paper, .84), alpha(color.paper, .34), alpha(color.paper, 0)]} locations={[0, .16, .4, .6]} />
          : <GlideGradient key="down" colors={[alpha(color.paper, 0), alpha(color.paper, .62), color.paper]} locations={[.34, .7, 1]} />}
        {roomy ? null : <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.paper }, under]} />}
      </View> : light ? <>
        <Image accessible={false} source={pictureSource(light, 300)} contentFit="cover" blurRadius={Platform.OS === 'ios' ? 70 : 24} cachePolicy="memory-disk" style={ui.light} />
        <GlideGradient colors={[alpha(color.paper, .5), alpha(color.paper, .84), color.paper]} />
      </> : null}
    </Animated.View>
  );
}

/** What a page says, on the screen of a chapter. It tells how far up it has gone. */
function Chapter({ width, height, position, here, lifts, frame, low, children }) {
  const onScroll = useAnimatedScrollHandler(event => {
    const lift = event.contentOffset.y;
    lifts.modify(all => {
      'worklet';
      all[position] = lift;
      return all;
    });
  });
  return (
    <View accessibilityElementsHidden={!here} importantForAccessibility={here ? 'auto' : 'no-hide-descendants'} style={{ width, height }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} alwaysBounceVertical={false} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[ui.page, low && ui.low, frame]}>{children}</Animated.ScrollView>
    </View>
  );
}

/** One of the marks at the head: a chapter, that fills as it is reached, and is gone to at a touch. */
function Mark({ label, position, offset, here, onPress }) {
  const { color } = useFolioTheme();
  const filled = useAnimatedStyle(() => ({ transform: [{ scaleX: interpolate(offset.get(), [position - 1, position], [0, 1], Extrapolation.CLAMP) }] }));
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: here }} onPress={onPress} style={ui.mark}>
      <View style={[ui.track, { backgroundColor: alpha(color.ink, .3) }]}><Animated.View style={[ui.fill, { backgroundColor: color.ink }, filled]} /></View>
    </Pressable>
  );
}

/** Covers what passes under the marks once the page on the screen has gone up. */
function TopShade({ offset, lifts, height }) {
  const { color } = useFolioTheme();
  const shown = useAnimatedStyle(() => {
    const at = Math.round(offset.get());
    return { opacity: interpolate(lifts.get()[at] ?? 0, [0, 36], [0, 1], Extrapolation.CLAMP) * Math.max(0, 1 - 2 * Math.abs(offset.get() - at)) };
  });
  return <Animated.View pointerEvents="none" style={[ui.top, { height: height + spacing.xl }, shown]}><GlideGradient colors={[color.paper, alpha(color.paper, .94), alpha(color.paper, 0)]} locations={[0, .66, 1]} /></Animated.View>;
}

/** The way on, by the name of what comes. */
function Next({ label, onPress }) {
  const { color } = useFolioTheme();
  return (
    <GlassPressable accessibilityRole="button" accessibilityLabel={`Siguiente: ${label}`} onPress={onPress} radius={touch.min / 2} style={ui.next} contentStyle={ui.nextInside}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.nextText, { color: color.ink }]}>{label}</Text>
      <Feather accessible={false} name="arrow-right" size={18} color={color.ink} />
    </GlassPressable>
  );
}

const addressOf = file => (file.startsWith('file:') ? file : 'file://' + file);

/** The year as a picture, to be sent as such, or in words. */
function SharePage({ recap: { name, totals, seconds, artist, otherArtists, song, otherSongs }, room: { roomy, across, down }, onShare }) {
  const pane = usePane();
  const { color } = useFolioTheme();
  const poster = useRef(null);
  const [ready, setReady] = useState(!song);
  const [state, setState] = useState('idle');
  const width = Math.round(Math.min(roomy ? across * .42 : across, down * (roomy ? .96 : .66) * posterSize.width / posterSize.height));
  const words = `Así suena tu ${totals.year}`;
  const send = async () => {
    setState('busy');
    try {
      const file = await captureRef(poster, { format: 'png', result: 'tmpfile', ...posterSize });
      success();
      await Sharing.shareAsync(addressOf(file), { mimeType: 'image/png', UTI: 'public.png', dialogTitle: words });
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <View style={[ui.share, roomy && ui.beside]}>
      <View style={ui.lifted}><View style={ui.sleeve}>
        <RecapPoster posterRef={poster} width={width} year={totals.year} name={name} seconds={seconds} artists={artist ? [artist, ...otherArtists] : []} songs={song ? [song, ...otherSongs] : []} onReady={() => setReady(true)} />
      </View></View>
      <View style={[ui.words, roomy && ui.grow]}>
        <Kicker>Tu {totals.year} en una imagen</Kicker>
        <Big lines={roomy ? 3 : 1} size={fitting(words, { width: roomy ? across - width - spacing.xxxl : across, most: roomy ? Math.min(96, down * .24) : 56, least: 34, lines: roomy ? 2 : 1 })}>{words}</Big>
        <View style={ui.actions}>
          <ActionButton icon="share" strong disabled={!ready || state === 'busy'} onPress={send}>Compartir imagen</ActionButton>
          <ActionButton label="Compartir como texto" onPress={onShare} style={pane && { backgroundColor: pane }}>Como texto</ActionButton>
        </View>
        {state === 'failed' ? <Text accessibilityRole="alert" style={[ui.failed, { color: color.ink }]}>No se pudo crear la imagen. Inténtalo de nuevo.</Text> : null}
      </View>
    </View>
  );
}

function Story({ onClose, onPlay, onArtist, onShare, ...told }) {
  const recap = useRecap(told);
  const { chapters } = recap;
  const { solidSurfaces, reduceMotion } = useFolioTheme();
  const insets = useSafeAreaInsets();
  // Of the window this is in, which on Android is not always the one of the app.
  const { width, height } = useSafeAreaFrame();
  const pager = useAnimatedRef();
  const [at, setAt] = useState(0);
  // The last chapter that has been seen: what moves the first time waits for it.
  const [seen, setSeen] = useState(0);
  if (at > seen) setSeen(at);
  // Turning the phone makes the pages anew, and they start from the chapter that was on the screen.
  const [turned, setTurned] = useState({ width, at: 0 });
  if (turned.width !== width) setTurned({ width, at });
  // Where the finger is among the chapters, and how far up each one of them has gone.
  const offset = useSharedValue(0);
  const lifts = useSharedValue(/** @type {number[]} */ ([]));
  useEffect(() => { lifts.set([]); }, [lifts, width]);

  const last = chapters.length - 1;
  const reach = position => {
    selection();
    setAt(position);
  };
  useAnimatedReaction(() => Math.max(0, Math.min(last, Math.round(offset.get()))), (now, before) => {
    if (before !== null && now !== before) scheduleOnRN(reach, now);
  });
  // While the phone turns, the pages of the width before still say where they are.
  const onScroll = useAnimatedScrollHandler(event => {
    if (Math.abs(event.layoutMeasurement.width - width) < 1) offset.set(event.contentOffset.x / width);
  });
  const go = position => { /** @type {any} */ (pager.current)?.scrollToOffset({ offset: width * position, animated: !reduceMotion }); };

  // Each chapter in the colours of its picture, as any page of the app.
  const chapter = chapters[Math.min(at, last)];
  const tone = chapter.face ? { urls: [chapter.face] } : chapter.of ? artworkTone(chapter.of) : { urls: [] };
  const { theme } = usePictureTheme({ enabled: !solidSurfaces, keep: true, ...tone });
  const { color } = theme;

  const lying = height < lowScreen;
  const roomy = width > height && width >= 600;
  const side = Math.round(Math.max(22, Math.min(72, width * .055)));
  const top = Math.max(insets.top, spacing.sm);
  const head = top + touch.min;
  const base = Math.max(insets.bottom, spacing.lg);
  const foot = lying ? insets.bottom : base + touch.min;
  const across = width - side * 2 - insets.left - insets.right;
  const room = { roomy, across, half: roomy ? across * .5 : across, down: height - head - foot - spacing.lg - spacing.xl };
  const frame = { paddingTop: head + spacing.lg, paddingLeft: insets.left + side, paddingRight: insets.right + side };
  const following = chapters[at + 1];
  const next = following ? <Next label={following.label} onPress={() => go(at + 1)} /> : null;

  return (
    <FolioTheme.Provider value={theme}>
      <Animated.View onAccessibilityEscape={onClose} style={[ui.root, { backgroundColor: color.paper }, glide]}>
        {chapters.map((entry, position) => (Math.abs(position - at) > 1 ? null
          : <Backdrop key={entry.id} position={position} offset={offset} lifts={lifts} picture={entry.picture} light={entry.of} moving={position === at} roomy={roomy} width={width} height={height} />))}
        <PictureShade top={top} />

        <Animated.FlatList key={width} ref={pager} horizontal pagingEnabled data={chapters} keyExtractor={entry => entry.id} showsHorizontalScrollIndicator={false}
          initialScrollIndex={turned.at} getItemLayout={(_, position) => ({ length: width, offset: width * position, index: position })} onScroll={onScroll} scrollEventThrottle={16} style={ui.pager}
          renderItem={({ item, index: position }) => (
            <Chapter width={width} height={height} position={position} here={position === at} lifts={lifts} low={Boolean(item.picture) && !roomy} frame={{ ...frame, paddingBottom: position === last ? base + spacing.sm : foot + spacing.xl }}>
              {item.id === 'share' ? <SharePage recap={recap} room={room} onShare={onShare} />
                : <RecapPage id={item.id} recap={recap} room={room} shown={position <= seen} onTouch={selection} onPlay={onPlay} onArtist={onArtist} />}
            </Chapter>
          )} />

        <TopShade offset={offset} lifts={lifts} height={head} />
        <GlideGradient colors={[alpha(color.paper, 0), alpha(color.paper, .92)]} style={[ui.base, { height: Math.round((foot || base) * 1.5) }]} />
        <View pointerEvents="box-none" style={[ui.head, { top, left: insets.left + side, right: insets.right + side }]}>
          <View accessibilityRole="tablist" style={ui.marks}>
            {chapters.map((entry, position) => <Mark key={entry.id} label={entry.label} position={position} offset={offset} here={position === at} onPress={() => go(position)} />)}
          </View>
          {lying ? next : null}
          <GlassButton icon="x" label="Cerrar el resumen" onPress={onClose} />
        </View>
        {lying ? null : <View pointerEvents="box-none" style={[ui.foot, { bottom: base, right: insets.right + side }]}>{next}</View>}
      </Animated.View>
    </FolioTheme.Provider>
  );
}

/**
 * "Tu resumen", the listener's year as a story in a few chapters that take the whole screen, each in the colours of its picture. They
 * follow the finger, and the marks at the head and the button at the foot go to them too. The songs sound without leaving it, and the
 * last chapter is a picture to be sent. What the chapters say is in RecapPages; in the window of a computer they are passed with the
 * wheel and the keys (ListeningRecap.web.js).
 */
export function ListeningRecap({ visible, onClose, onArtist, ...recap }) {
  const { reduceMotion } = useFolioTheme();
  const then = useRef(/** @type {(() => void) | null} */ (null));
  const gone = useCallback(() => {
    const next = then.current;
    then.current = null;
    next?.();
  }, []);
  // A song that only has its video brings the player, which cannot be seen until this has gone. Only iOS says when that is.
  useEffect(() => (visible ? covering(next => {
    then.current = next;
    onClose();
    setTimeout(gone, Platform.OS === 'ios' ? 900 : 0);
  }) : undefined), [gone, onClose, visible]);
  return (
    <Modal visible={visible} animationType={reduceMotion ? 'none' : 'fade'} supportedOrientations={modalOrientations} backdropColor={heroColor.background}
      onRequestClose={onClose} onDismiss={gone} statusBarTranslucent navigationBarTranslucent>
      <SystemBars light />
      <SafeAreaProvider><OnDark><Story {...recap} onClose={onClose} onArtist={artist => { onClose(); onArtist(artist); }} /></OnDark></SafeAreaProvider>
    </Modal>
  );
}

const ui = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  grow: { flex: 1, minWidth: 0 },
  picture: { position: 'absolute', top: 0, right: 0, overflow: 'hidden' },
  light: { ...StyleSheet.absoluteFill, opacity: .8, transform: [{ scale: 1.3 }] },
  pager: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center' },
  low: { justifyContent: 'flex-end' },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  base: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  head: { position: 'absolute', height: touch.min, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  marks: { flex: 1, flexDirection: 'row' },
  mark: { flex: 1, height: touch.min, justifyContent: 'center', paddingEnd: 5 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill, transformOrigin: 'left' },
  foot: { position: 'absolute' },
  // As wide with any of the names: it stays still as they change.
  next: { minHeight: touch.min, minWidth: 176 },
  nextInside: { gap: spacing.sm, paddingHorizontal: 18 },
  nextText: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  share: { gap: spacing.xl },
  beside: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxxl },
  words: { gap: spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  lifted: { alignSelf: 'center', borderRadius: 18, borderCurve: 'continuous', boxShadow: '0 12px 36px rgba(0, 0, 0, .34)' },
  sleeve: { borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden' },
  failed: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
});
