import React, { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import Animated, { FadeIn, FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWindowInk } from '../app/windowInk.js';
import { windows } from '../app/windows.js';
import { artworkTone, pictureSource } from '../components/Artwork.js';
import { ActionButton } from '../components/Controls.js';
import { glide } from '../components/glide.js';
import { DeskKey, inTitle, keyRadius } from '../desk/DeskKey.js';
import { useSteps } from '../desk/recapSteps.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { OnDark } from '../theme/OnDark.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, curves, durations, spacing, type } from '../theme/tokens.js';
import { Big, Kicker, Line, RecapPage, useRecap } from './RecapPages.js';
import { fitting } from './recapFigures.js';
import { posterSize, RecapPoster } from './RecapPoster.js';

// From this width on the picture is beside the words; in a narrower window, over them.
const roomyFrom = 860;
// What the buttons of the window take of its edge, at the end.
const windowButtons = 142;
const footer = 76;
// What is on a page grows with the window from this size on, letters and rows too: on a large screen it would be lost otherwise.
const drawnFor = { width: 1536, height: 816, most: 1.7 };
// Where the words that do not fit go out of sight, at the foot of a page.
const dissolves = 28;

/** What is behind the words of a chapter: its picture, whole, dissolving into the page, or the light of it alone. */
function Backdrop({ shown, picture, light, roomy, width, height }) {
  const { color } = useFolioTheme();
  const place = roomy ? { width: Math.round(width * .6), height } : { width, height: Math.round(height * .56) };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, ui.eases, !shown && ui.gone]}>
      {picture ? <View style={[ui.picture, place, roomy ? ui.meltsAcross : ui.meltsDown]}>{picture(place, shown)}</View> : light ? <>
        <Image accessible={false} source={pictureSource(light, 120)} contentFit="cover" blurRadius={28} cachePolicy="memory" style={ui.light} />
        <LinearGradient colors={[alpha(color.paper, .5), alpha(color.paper, .84), color.paper]} style={StyleSheet.absoluteFill} />
      </> : null}
    </View>
  );
}

/** The year as a picture that is copied, to be pasted in a conversation, or saved. */
function Share({ height, wide, roomy, scale, recap: { name, totals, seconds, artist, otherArtists, song, otherSongs }, onShare }) {
  const { color } = useFolioTheme();
  const { year } = totals;
  const poster = useRef(null);
  const [ready, setReady] = useState(!song);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState('');
  const width = Math.round(Math.min(wide * (roomy ? .42 : 1), height * posterSize.width / posterSize.height));
  const besides = roomy ? wide - width - spacing.xxxl : wide;
  const draw = () => captureRef(poster, { format: 'png', ...posterSize });
  const send = async (task, said) => {
    setBusy(true);
    setTold('');
    const done = await task().catch(() => null);
    setTold(done === null ? 'No se pudo crear la imagen. Inténtalo de nuevo.' : done === false ? '' : said);
    setBusy(false);
  };
  const copy = () => send(async () => { await windows.copyImage(await draw()); }, 'Imagen copiada. Pégala donde quieras.');
  const save = () => send(async () => windows.saveAs(await draw(), `Mi ${year} en Ondarco.png`), 'Imagen guardada.');
  return (
    <View style={[ui.halves, !roomy && ui.stacked]}>
      {/* The picture is drawn at the size it has on the screen, for it to be copied as it is seen. */}
      <View style={[ui.sleeve, { width: Math.round(width * scale), zoom: 1 / scale }]}>
        <RecapPoster posterRef={poster} width={Math.round(width * scale)} year={year} name={name} seconds={seconds} artists={artist ? [artist, ...otherArtists] : []} songs={song ? [song, ...otherSongs] : []} onReady={() => setReady(true)} />
      </View>
      <View style={[ui.words, roomy && ui.grow]}>
        <Kicker>Tu {year} en una imagen</Kicker>
        <Big size={fitting(`Así suena tu ${year}`, { width: besides, most: roomy ? Math.min(132, height * .24) : 56, least: 36 })}>Así suena tu {year}</Big>
        <Line large>Cópiala y pégala en un chat, o guárdala en el ordenador.</Line>
        <View style={ui.actions}>
          <ActionButton icon="copy" strong disabled={!ready || busy} onPress={copy}>Copiar imagen</ActionButton>
          <ActionButton icon="download" disabled={!ready || busy} onPress={save} style={{ backgroundColor: alpha(color.ink, .14) }}>Guardar imagen</ActionButton>
          <ActionButton icon="type" style={{ backgroundColor: alpha(color.ink, .14) }} onPress={() => { onShare(); setTold('Texto copiado. Pégalo donde quieras.'); }}>Copiar como texto</ActionButton>
        </View>
        <Text accessibilityLiveRegion="polite" style={[ui.line, ui.told]}>{told}</Text>
      </View>
    </View>
  );
}

/** The chapters of the story, over the page: where one is, and any of them at a press. In a narrow window only how many there are. */
function Chapters({ chapters, at, named, onGo }) {
  const { color, styles } = useFolioTheme();
  return (
    <View accessibilityRole="tablist" style={[ui.chapters, !named && styles.grow]} {...inTitle}>
      {chapters.map((chapter, position) => {
        const here = position === at;
        return (
          <Pressable key={chapter.id} accessibilityRole="tab" accessibilityLabel={chapter.label} accessibilityState={{ selected: here }} onPress={() => onGo(position)}
            style={({ pressed }) => [named ? ui.chapter : ui.segment, named && here && { backgroundColor: alpha(color.ink, .15) }, pressed && styles.pressed]}>
            {named ? <Text numberOfLines={1} style={[ui.chapterName, { color: here ? color.ink : color.soft }]}>{chapter.label}</Text>
              : <View style={[ui.mark, { backgroundColor: alpha(color.ink, position <= at ? 1 : .3) }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

function Story({ onClose, onPlay, onArtist, onShare, ...told }) {
  const recap = useRecap(told);
  const { chapters } = recap;
  const { solidSurfaces, reduceMotion } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [{ at, way }, setPlace] = useState({ at: 0, way: 1 });

  const roomy = width >= roomyFrom;
  const top = insets.top || 44;
  const scale = roomy ? Math.max(1, Math.min(drawnFor.most, width / drawnFor.width, height / drawnFor.height)) : 1;
  const side = Math.round(Math.max(20, Math.min(110, width * .055)));
  // In the measures of the page, which the window makes larger.
  const across = (width - side * 2) / scale;
  const down = (height - top - footer) / scale - dissolves - spacing.sm;
  const room = { roomy, across, down, half: roomy ? across * .5 : across };

  const chapter = chapters[Math.min(at, chapters.length - 1)];
  const go = position => {
    const next = Math.max(0, Math.min(chapters.length - 1, position));
    if (next !== at) setPlace({ at: next, way: next > at ? 1 : -1 });
  };
  const root = useSteps(by => go(at + by));

  // Each chapter in the colours of its picture, as any page of the app.
  const tone = chapter.face ? { urls: [chapter.face] } : chapter.of ? artworkTone(chapter.of) : { urls: [] };
  const { theme } = usePictureTheme({ enabled: !solidSurfaces, keep: true, ...tone });
  const { color, styles } = theme;
  useWindowInk(color.ink);

  const following = chapters[at + 1];

  return (
    <FolioTheme.Provider value={theme}>
      <Animated.View ref={root} style={[ui.root, { backgroundColor: color.paper }, glide]}>
        {chapters.map((entry, position) => <Backdrop key={entry.id} shown={position === at} picture={entry.picture} light={entry.of} roomy={roomy} width={width} height={height} />)}
        <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, .42)', 'rgba(0, 0, 0, 0)']} style={[ui.shade, { height: top * 2 }]} />
        <LinearGradient pointerEvents="none" colors={[alpha(color.paper, 0), alpha(color.paper, .9)]} style={[ui.base, { height: footer * 1.6 }]} />

        <View pointerEvents="box-none" style={[ui.head, { height: top }]}>
          <View {...inTitle}><DeskKey icon="chevron-left" iconSize={20} text="Salir" label="Salir del resumen" tint={color.ink} onPress={onClose} /></View>
          <View pointerEvents="box-none" style={ui.centre}><Chapters chapters={chapters} at={at} named={roomy} onGo={go} /></View>
        </View>

        <Animated.View key={chapter.id} entering={(reduceMotion ? FadeIn.duration(durations.fast) : way > 0 ? FadeInRight.duration(durations.settle) : FadeInLeft.duration(durations.settle)).easing(curves.easeOut)} style={ui.stage}>
          <ScrollView style={[ui.scroller, { zoom: scale }]} contentContainerStyle={[ui.page, !roomy && Boolean(chapter.picture) && ui.low, { paddingHorizontal: side / scale }]}>
            {chapter.id === 'share' ? <Share height={Math.round(down * (roomy ? .94 : .62))} wide={across} roomy={roomy} scale={scale} recap={recap} onShare={onShare} />
              : <RecapPage id={chapter.id} recap={recap} room={room} onPlay={onPlay} onArtist={onArtist} />}
          </ScrollView>
        </Animated.View>

        <View pointerEvents="box-none" style={[ui.foot, { paddingHorizontal: side }]}>
          <View style={styles.grow}>{roomy && at === 0 ? <Text style={[ui.kicker, { color: color.soft }]}>← → o la rueda del ratón</Text> : null}</View>
          {at > 0 ? <DeskKey icon="arrow-left" iconSize={19} size={42} label="Anterior" tint={color.ink} onPress={() => go(at - 1)} style={{ backgroundColor: alpha(color.ink, .12) }} /> : null}
          {following ? <Pressable accessibilityRole="button" accessibilityLabel={`Siguiente: ${following.label}`} onPress={() => go(at + 1)}
            style={({ pressed }) => [ui.next, { backgroundColor: color.ink }, pressed && styles.pressed]}>
            <Text numberOfLines={1} style={[ui.nextText, { color: color.paper }]}>{following.label}</Text>
            <Feather accessible={false} name="arrow-right" size={18} color={color.paper} />
          </Pressable> : null}
        </View>
      </Animated.View>
    </FolioTheme.Provider>
  );
}

/**
 * "Tu resumen" in the window of a computer: the listener's year as a story in a few chapters that take the whole window, each in the
 * colours of its picture. One goes through them with the wheel, the arrows, the button at the foot or the names above. The songs sound
 * without leaving it, and the last chapter is a picture to be pasted or saved. What the chapters say is in RecapPages; on a phone they
 * follow the finger (ListeningRecap.js).
 */
export function ListeningRecap({ visible, onClose, onArtist, ...recap }) {
  const { reduceMotion } = useFolioTheme();
  return (
    <Modal visible={visible} animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <SafeAreaProvider><OnDark><Story {...recap} onClose={onClose} onArtist={artist => { onClose(); onArtist(artist); }} /></OnDark></SafeAreaProvider>
    </Modal>
  );
}

const ui = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  grow: { flex: 1, minWidth: 0 },
  eases: /** @type {any} */ ({ transitionProperty: 'opacity', transitionDuration: `${durations.glide}ms`, transitionTimingFunction: 'ease-in-out' }),
  gone: { opacity: 0 },
  picture: { position: 'absolute', top: 0, right: 0, overflow: 'hidden' },
  meltsAcross: /** @type {any} */ ({ maskImage: 'linear-gradient(to right, transparent, rgba(0, 0, 0, .16) 16%, rgba(0, 0, 0, .66) 38%, #000 58%)' }),
  meltsDown: /** @type {any} */ ({ maskImage: 'linear-gradient(to bottom, #000 40%, rgba(0, 0, 0, .6) 66%, transparent)' }),
  light: { ...StyleSheet.absoluteFill, opacity: .8, transform: [{ scale: 1.2 }] },
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
  base: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: 10, paddingEnd: windowButtons, gap: spacing.md },
  centre: { flex: 1, minWidth: 0, alignItems: 'center' },
  chapters: { flexDirection: 'row', gap: 2, maxWidth: '100%' },
  chapter: { height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: keyRadius, flexShrink: 1 },
  chapterName: { fontSize: 13, lineHeight: 18, fontWeight: '600', paddingEnd: 1 },
  segment: { flex: 1, height: 30, justifyContent: 'center' },
  mark: { height: 3, borderRadius: 2 },
  stage: { flex: 1, minHeight: 0 },
  scroller: /** @type {any} */ ({ flex: 1, maskImage: `linear-gradient(to bottom, #000 calc(100% - ${dissolves}px), transparent)` }),
  page: { flexGrow: 1, justifyContent: 'center', paddingTop: spacing.sm, paddingBottom: dissolves },
  low: { justifyContent: 'flex-end' },
  halves: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxxl },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.xl },
  words: { gap: spacing.md },
  kicker: { ...type.kicker, fontSize: 12, lineHeight: 16 },
  line: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  sleeve: { borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden', alignSelf: 'center', boxShadow: '0 12px 36px rgba(0, 0, 0, .34)' },
  told: { color: '#F6F2EB', minHeight: 21 },
  foot: { height: footer, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  next: { height: 42, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 18, borderRadius: keyRadius + 2 },
  nextText: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
});
