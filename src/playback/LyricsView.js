import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import Animated, {
  FadeIn, cancelAnimation, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useKeepAwake } from 'expo-keep-awake';
import { ActionButton } from '../components/Controls.js';
import { edgeFade } from '../components/edgeFade.js';
import { selection } from '../components/haptics.js';
import { PulseSkeleton } from '../components/motion.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { getLyrics } from '../services/youtubeMusic.js';
import { findLyrics, getSyncedLyrics, lineAt, lyricsQuery } from '../services/syncedLyrics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, motion, spacing } from '../theme/tokens.js';
import { LyricPicker } from './LyricCard.js';
import { breakBeats, playFrom, withIntro } from './lyricLines.js';
import { usePlaybackTime } from './usePlaybackTime.js';

// A line lights up a moment before it is sung, as the eye reads ahead of the voice.
const lead = .25;
// After the listener scrolls by hand, the view stops following the song for a few seconds.
const holdAfterDrag = 4000;
// A word lights up nearer to the moment it is sung than a line does.
const wordLead = .08;
const noWords = [];
// The lines dissolve over this many points before the controls, where the buttons of the lyrics are, and over fewer at the top.
const fade = 64;
const topFade = 28;
// The buttons over the foot of the lyrics (PlayerScreen): a line is gone by the middle of them.
const underButtons = 22;
// The sung line rests this far down the open part of the view.
const restingAt = .24;
const glideSpring = { duration: 620, dampingRatio: 1 };

function loadLyrics(track, signal) {
  return findLyrics({
    signal,
    timed: () => getSyncedLyrics(track, { signal }),
    plain: async () => {
      const videoId = youtubeVideoId(track);
      return videoId ? getLyrics(videoId, { signal }) : null;
    },
  });
}

// A connection that drops is tried once more; a server that does not answer in time is not waited for twice.
const retryLyrics = (failures, error) => failures < 1 && error?.name !== 'AbortError';

/** How the lyrics of a song are asked for: once, and kept for the session. The search tells its versions apart by their `duration`. */
export const lyricsOptions = (track, duration) => ({ queryKey: [lyricsQuery, track.id], staleTime: Infinity, gcTime: 30 * 60_000, retry: retryLyrics,
  queryFn: ({ signal }) => loadLyrics({ title: track.title, artist: track.artist, duration, id: track.id, externalId: track.externalId }, signal) });

/** The lyrics of a song. One request per song, made only once they are asked for (`enabled`), and kept for the session. */
export function useLyrics(track, audio, enabled = true) {
  const duration = track.duration ?? (audio.status.duration > 0 ? Math.round(audio.status.duration) : undefined);
  const lyrics = useQuery({ ...lyricsOptions(track, duration), enabled });
  const { data } = lyrics;
  // Half a minute from somewhere in the song (services/reserveAudio.js) cannot be followed line by line: its words are read as they are.
  return audio.format?.excerpt && data?.lines.length ? { ...lyrics, data: { ...data, lines: noWords, plain: data.plain ?? data.lines.map(line => line.text).join('\n') } } : lyrics;
}

/** Mounted, it keeps the screen on. */
function StayAwake() {
  useKeepAwake();
  return null;
}

/**
 * The song's lyrics. Timed lyrics follow the audio line by line, and word by word when they are timed too: tapping a line
 * plays from there. Without timing, the plain lyrics are shown as text. `picking` chooses lines to share as a picture instead.
 *
 * Inside the player the controls lie over the last `covered` points of the view, until `away` (a shared value from 0 to 1)
 * takes them off the screen for the `full` lyrics, which keep it on. They are `small` in the panel of a computer, which is always there.
 */
export function LyricsView({ track, audio, bottomInset = 0, padding, picking = false, covered = 0, away, full = false, small = false }) {
  const { styles, reduceMotion, largeLyrics } = useFolioTheme();
  // The lyrics take the skeleton's place in a fade, not at once.
  const arrival = reduceMotion ? undefined : FadeIn.duration(durations.base);
  const lyrics = useLyrics(track, audio);
  const frame = [styles.playerContent, { paddingHorizontal: padding, paddingBottom: bottomInset + 48 }];
  // Without a connection the request waits for it, and goes on by itself when it is back.
  if (lyrics.isPending && lyrics.isPaused) return <View style={frame}><Text accessibilityLiveRegion="polite" style={styles.intro}>Sin conexión. La letra aparecerá cuando vuelva.</Text></View>;
  if (lyrics.isPending) return <LyricsSkeleton frame={frame} />;
  if (lyrics.isError) return <View style={frame}><ActionButton icon="refresh-cw" onPress={() => lyrics.refetch()}>No se pudo cargar la letra. Reintentar</ActionButton></View>;
  if (!lyrics.data) return <View style={[frame, Platform.OS === 'web' && ui.middle]}><Text style={styles.intro}>No hay letra para esta canción.</Text></View>;
  if (picking) return <PickLines lyrics={lyrics.data} track={track} audio={audio} frame={frame} bottomInset={bottomInset} />;
  if (lyrics.data.lines.length) {
    return <Animated.View entering={arrival} style={styles.grow}>
      {(full || !covered) && !small ? <StayAwake /> : null}
      <TimedLyrics lyrics={lyrics.data} audio={audio} padding={padding} covered={covered} away={away} full={full} small={small} bottomInset={bottomInset} />
    </Animated.View>;
  }
  return (
    <Animated.View entering={arrival} style={[styles.grow, { marginBottom: covered }]}>
      <ScrollView style={styles.grow} contentContainerStyle={frame} showsVerticalScrollIndicator={false}>
        <Text style={styles.muted}>Letra sin sincronizar con la música</Text>
        <Text selectable style={[styles.playerTitle, ui.plain, small && ui.plainSmall, largeLyrics && (small ? ui.plain : ui.plainLarge)]}>{lyrics.data.plain}</Text>
        {lyrics.data.source ? <Text style={styles.muted}>{lyrics.data.source}</Text> : null}
      </ScrollView>
    </Animated.View>
  );
}

/** The line that is sung now, by its place. It follows the player without a timer per frame: one timeout to the start of the next line, reset by every report. */
export function useSungLine(lines, audio, ahead = lead) {
  const { currentTime } = usePlaybackTime(audio);
  const playing = Boolean(audio.status.playing);
  const rate = audio.rate ?? 1;
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    const reportedAt = Date.now();
    const base = (currentTime || 0) + ahead;
    let timer;
    const update = () => {
      const now = base + (playing ? (Date.now() - reportedAt) / 1000 * rate : 0);
      const sung = lineAt(lines, now);
      setIndex(sung);
      const next = lines[sung + 1];
      if (playing && next) timer = setTimeout(update, Math.max(30, (next.time - now) * 1000 / rate));
    };
    timer = setTimeout(update, 0);
    return () => clearTimeout(timer);
  }, [currentTime, lines, playing, rate, ahead]);
  return index;
}

/** Starts from the line being sung; the breaks between verses are left out. */
function PickLines({ lyrics, track, audio, frame, bottomInset }) {
  const { currentTime } = usePlaybackTime(audio);
  const [start] = useState(() => lineAt(lyrics.lines, (currentTime || 0) + lead));
  const timed = lyrics.lines.length > 0;
  const lines = timed ? lyrics.lines.map(line => line.text) : String(lyrics.plain).split('\n');
  const sung = timed && start >= 0 ? lines.slice(0, start + 1).filter(line => line.trim()).length - 1 : -1;
  return <LyricPicker track={track} lines={lines.map(line => line.trim()).filter(Boolean)} start={sung} frame={frame} bottomInset={bottomInset} />;
}

/** An instrumental break: three dots that light up one after another as it goes by, and breathe while they do. */
function BreakDots({ sung, word }) {
  const { color, reduceMotion } = useFolioTheme();
  return (
    <Animated.View style={[ui.dots, sung && !reduceMotion && breathing]}>
      {[0, 1, 2].map(dot => <Animated.View key={dot} style={[ui.dot, { backgroundColor: color.ink, opacity: !sung || dot <= word ? 1 : .3 }, !reduceMotion && ui.dotEase]} />)}
    </Animated.View>
  );
}

/** What goes by in the page of the lyrics: it dissolves at the edges of the open part instead of lying over the controls. */
function Passing({ offset, bottom, onPlace, children }) {
  const place = useSharedValue(/** @type {{ y: number, height: number } | null} */ (null));
  const edges = useAnimatedStyle(() => {
    const at = place.get();
    if (!at || !bottom.get()) return { opacity: 1 };
    return { opacity: edgeFade(at.y - offset.get(), at.height, 0, bottom.get(), fade, topFade) };
  });
  return (
    <Animated.View style={edges} onLayout={event => {
      const { y, height } = event.nativeEvent.layout;
      place.set({ y, height });
      onPlace?.(y);
    }}>
      {children}
    </Animated.View>
  );
}

/**
 * One line. `state` is 'sung', 'past' or 'next', and `word` how far into it the song is. A file that times its words is laid
 * out word by word from the start, so that no line moves when its turn comes.
 */
const LyricLine = React.memo(function LyricLine({ line, position, state, word, opacity, offset, bottom, small, onPlace, onPress }) {
  const { color, reduceMotion, largeLyrics } = useFolioTheme();
  const sung = state === 'sung';
  const words = line.words ?? noWords;
  const size = [ui.text, small && ui.textSmall, largeLyrics && (small ? ui.textMiddle : ui.textLarge)];
  return (
    <Passing offset={offset} bottom={bottom} onPlace={y => onPlace(position, y)}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: sung }} accessibilityLabel={line.text || 'Instrumental'}
        accessibilityHint="Reproduce la canción desde esta línea" onPress={() => onPress(line.time)} style={[ui.line, small && ui.lineSmall]}>
        <Animated.View style={[ui.origin, { opacity, transform: [{ scale: sung || reduceMotion ? 1 : .95 }] }, reduceMotion ? ui.ease : ui.grow]}>
          {!line.text ? <BreakDots sung={sung} word={word} /> : words.length ? (
            <View style={ui.words}>
              {words.map((entry, at) => {
                const spaced = /\s$/.test(entry.text) || /^\s/.test(words[at + 1]?.text ?? '');
                return <Animated.Text key={at} style={[size, { color: color.ink, opacity: !sung || at <= word ? 1 : .42 }, spaced && (small ? ui.wordGapSmall : ui.wordGap), ui.ease]}>
                  {entry.text.trim()}
                </Animated.Text>;
              })}
            </View>
          ) : <Text style={[size, { color: color.ink }]}>{line.text}</Text>}
        </Animated.View>
      </Pressable>
    </Passing>
  );
});

/**
 * The lyrics as a page that follows the song: the sung line glides to its place near the top and grows into it, and the lines
 * dissolve at the edges of the view instead of being cut. Scrolled by hand, every line is lit to be read, and after a while
 * the page goes back to the song.
 */
function TimedLyrics({ lyrics, audio, padding, covered, away, full, small, bottomInset }) {
  const { styles, reduceMotion, highContrast } = useFolioTheme();
  const lines = useMemo(() => withIntro(lyrics.lines), [lyrics.lines]);
  const index = useSungLine(lines, audio);
  const words = useMemo(() => lines[index]?.words ?? breakBeats(lines, index), [index, lines]);
  const word = useSungLine(words, audio, wordLead);
  const [reading, setReading] = useState(false);
  // The lines that wait stay readable (3:1 at this size) over the brightest part of the background.
  const [past, ahead] = reading ? [.88, .88] : highContrast ? [.74, .86] : [.46, .6];

  const list = useAnimatedRef();
  const offset = useSharedValue(0);
  const height = useSharedValue(0);
  const glide = useSharedValue(-1);
  const still = useSharedValue(0);
  const leaving = away ?? still;
  // Where the open part of the view ends: at the controls, or at the foot of the screen once they are away.
  const bottom = useDerivedValue(() => (height.get() ? height.get() - covered - underButtons + (covered - bottomInset) * leaving.get() : 0));
  useAnimatedReaction(() => glide.get(), (y, before) => {
    if (y >= 0 && before !== null && y !== before) scrollTo(list, 0, y, false);
  });

  const positions = useRef([]);
  const room = useRef(0);
  const placed = useRef(false);
  const target = useRef({ index, full });
  // The sung line to its place: at once when the lyrics open in the middle of a song, and gliding from then on.
  const place = useCallback(() => {
    const { index: line, full: whole } = target.current;
    const y = positions.current[line];
    if (line < 0 || y === undefined || !room.current) return;
    const open = room.current - (whole ? bottomInset : covered);
    const to = Math.max(0, y - open * restingAt);
    const jump = reduceMotion || !placed.current;
    placed.current = true;
    scheduleOnUI(() => {
      'worklet';
      if (jump) { cancelAnimation(glide); glide.set(-1); scrollTo(list, 0, to, false); return; }
      glide.set(Math.max(0, offset.get()));
      glide.set(withSpring(to, glideSpring));
    });
  }, [bottomInset, covered, glide, list, offset, reduceMotion]);
  useEffect(() => {
    target.current = { index, full };
    if (!reading) place();
  }, [full, index, place, reading]);

  const hold = useRef(undefined);
  useEffect(() => () => clearTimeout(hold.current), []);
  const taken = useCallback(() => {
    clearTimeout(hold.current);
    setReading(true);
  }, []);
  const released = useCallback(() => {
    clearTimeout(hold.current);
    hold.current = setTimeout(() => setReading(false), holdAfterDrag);
  }, []);
  const turned = useCallback(() => {
    cancelAnimation(glide);
    glide.set(-1);
    setReading(true);
    released();
  }, [glide, released]);
  const onScroll = useAnimatedScrollHandler({
    onScroll: event => { offset.set(event.contentOffset.y); },
    onBeginDrag: () => {
      cancelAnimation(glide);
      glide.set(-1);
      scheduleOnRN(taken);
    },
    onEndDrag: () => { scheduleOnRN(released); },
    onMomentumEnd: () => { if (glide.get() < 0) scheduleOnRN(released); },
  });

  const onPlace = useCallback((position, y) => {
    positions.current[position] = y;
    // The line is often known before its place is.
    if (position === target.current.index && !placed.current) place();
  }, [place]);
  // The lines keep the same handler while the player reports: only the ones whose turn changes are drawn again.
  const latest = useRef(audio);
  useEffect(() => { latest.current = audio; }, [audio]);
  const onPress = useCallback(seconds => {
    selection();
    clearTimeout(hold.current);
    setReading(false);
    playFrom(latest.current, seconds);
  }, []);

  return (
    // The wheel of a mouse takes the page as a finger does.
    <Animated.ScrollView ref={list} {...{ onWheel: turned }} style={styles.grow} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: padding, paddingTop: spacing.sm, paddingBottom: covered + 260 }}
      onLayout={event => {
        room.current = event.nativeEvent.layout.height;
        height.set(event.nativeEvent.layout.height);
        if (!placed.current) place();
      }}>
      {lines.map((line, position) => {
        const state = position === index ? 'sung' : position < index ? 'past' : 'next';
        return <LyricLine key={position} line={line} position={position} state={state} word={state === 'sung' ? word : -1}
          opacity={state === 'sung' ? 1 : state === 'past' ? past : ahead} offset={offset} bottom={bottom} small={small} onPlace={onPlace} onPress={onPress} />;
      })}
      <Passing offset={offset} bottom={bottom}><Text style={[styles.muted, ui.source]}>{lyrics.source}</Text></Passing>
    </Animated.ScrollView>
  );
}

/** While the lyrics load: lines of their shape, so the page does not jump when they arrive. */
function LyricsSkeleton({ frame }) {
  const { color } = useFolioTheme();
  return (
    <View accessible accessibilityLabel="Cargando la letra" accessibilityLiveRegion="polite" style={frame}>
      <PulseSkeleton style={ui.skeleton}>
        {[78, 62, 88, 54, 70, 46, 82].map((width, line) => <View key={line} style={[ui.skeletonLine, { width: `${width}%`, backgroundColor: color.wash }]} />)}
      </PulseSkeleton>
    </View>
  );
}

const breathing = {
  animationName: { from: { transform: [{ scale: 1 }] }, to: { transform: [{ scale: 1.14 }] } },
  animationDuration: 1100, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out',
};

const ui = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  plain: { fontSize: 24, lineHeight: 34, marginVertical: 20 },
  line: { paddingVertical: 9 },
  origin: { transformOrigin: 'left center' },
  text: { fontSize: 30, lineHeight: 38, fontWeight: '800', letterSpacing: -.6 },
  textLarge: { fontSize: 39, lineHeight: 48, letterSpacing: -.8 },
  lineSmall: { paddingVertical: 6 },
  textSmall: { fontSize: 20, lineHeight: 27, fontWeight: '700', letterSpacing: -.3 },
  textMiddle: { fontSize: 25, lineHeight: 33, fontWeight: '700', letterSpacing: -.4 },
  plainSmall: { fontSize: 17, lineHeight: 26, marginVertical: 12 },
  wordGapSmall: { marginEnd: 5 },
  plainLarge: { fontSize: 31, lineHeight: 43 },
  ease: { transitionProperty: 'opacity', transitionDuration: durations.base },
  grow: { transitionProperty: ['opacity', 'transform'], transitionDuration: 420, transitionTimingFunction: motion.cssEaseOut },
  words: { flexDirection: 'row', flexWrap: 'wrap' },
  wordGap: { marginEnd: 8 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 38, alignSelf: 'flex-start', transformOrigin: 'left center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotEase: { transitionProperty: 'opacity', transitionDuration: 500 },
  source: { marginTop: 24 },
  skeleton: { gap: 18, marginTop: 20 },
  skeletonLine: { height: 26, borderRadius: 8 },
});
