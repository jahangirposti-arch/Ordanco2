import React, { use, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { useAnimatedStyle, useSharedValue, withDecay, withRepeat, withTiming } from 'react-native-reanimated';
import { brandArcs } from '../app/brandAssets.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, spacing, touch, type } from '../theme/tokens.js';
import { Artwork } from './Artwork.js';
import { sweeps } from './BrandArcs.js';
import { ActionButton, PlayButton } from './Controls.js';
import { selection } from './haptics.js';
import { showMenu } from './GlassMenu.js';
import { PressableScale } from './motion.js';

// Seconds an arc takes to go round. They go opposite ways, and never meet twice in the same place.
const laps = { outer: 22, inner: -15 };
// The two arcs are of the same ink, the outer one further back.
const depth = { outer: .4, inner: .86 };

/** The name of each kind of wave (library/wave.js), its icon in the menu and what it plays. */
const kinds = {
  mixed: { label: 'Equilibrada', icon: 'infinite-outline', text: 'Lo que te gusta y algo nuevo, sin parar.' },
  known: { label: 'Lo mío', icon: 'heart-outline', text: 'Tus canciones, una detrás de otra.' },
  new: { label: 'Por descubrir', icon: 'sparkles-outline', text: 'Canciones que aún no conoces, a tu medida.' },
};

/** One arc of the logo. While the wave sounds it turns, on the UI thread; when it stops it runs down like a record. */
function Arc({ which, turning, still, tint }) {
  const angle = useSharedValue(0);
  const lap = laps[which];
  useEffect(() => {
    if (!turning) return undefined;
    const from = angle.get() % 360;
    angle.set(from);
    angle.set(withRepeat(withTiming(from + 360 * Math.sign(lap), { duration: Math.abs(lap) * 1000, easing: curves.linear }), -1));
    return () => angle.set(withDecay({ velocity: 360 / lap, deceleration: .997 }));
  }, [angle, lap, turning]);
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, still ? null : sweeps[which]]}>
      <Animated.View style={[StyleSheet.absoluteFill, turned]}>
        <Animated.Image source={brandArcs[which]} resizeMode="contain" fadeDuration={0} style={[ui.arc, { tintColor: tint, opacity: depth[which] }]} />
      </Animated.View>
    </Animated.View>
  );
}

/** The logo, with a cover for its point: two arcs of a wave round what sounds. Without a cover it has its own point. */
function Record({ track, size, turning }) {
  const { color, reduceMotion } = useFolioTheme();
  const disc = Math.round(size * .54);
  return (
    <View style={{ width: size, height: size }}>
      <Arc which="outer" turning={turning && !reduceMotion} still={reduceMotion} tint={color.ink} />
      <Arc which="inner" turning={turning && !reduceMotion} still={reduceMotion} tint={color.ink} />
      <View style={[StyleSheet.absoluteFill, ui.center]}>
        {track ? <Artwork track={track} size={disc} radius={disc / 2} />
          : <View style={{ width: size * .2, height: size * .2, borderRadius: size, backgroundColor: color.accent }} />}
      </View>
    </View>
  );
}

/**
 * "Tu onda", what Home leads with: the logo come alive round a cover, and one button that puts on music without having
 * to choose it (library/wave.js). `fresh` are the new songs Home has found, `cover` the song whose cover it shows until
 * it sounds, and `empty` says that there is nothing to make it of yet: it then shows the way to the first song.
 *
 * It hears what plays by itself, so that a new song does not draw all of Home again. The arcs only turn while they can be
 * seen (`active`).
 */
export function WaveHero({ fresh, cover, kind, empty, active, layout, nav }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const now = use(NowPlaying);
  const on = Boolean(now?.track && now.order?.[0]?.wave);
  const playing = on && Boolean(now?.playing);
  const { label, text } = kinds[kind] ?? kinds.mixed;
  const stacked = layout.largeText || layout.contentWidth < 280;
  const size = Math.round(stacked ? Math.min(layout.contentWidth * .8, 240) : Math.min(layout.contentWidth * .585, layout.shortLandscape ? lyingRecord : 280));
  const copyWidth = stacked ? undefined : layout.contentWidth - size - spacing.sm;
  // The title is as large as its column lets it be.
  const title = stacked ? 48 : Math.min(48, Math.round(copyWidth * .33));
  const start = () => (on ? now?.toggle() : nav.playWave(fresh));

  function choose() {
    showMenu('Cómo es tu onda', Object.entries(kinds).map(([id, item]) => ({ icon: item.icon, label: item.label, hint: item.text, chosen: id === kind, onPress: () => {
      if (id === kind) return;
      selection();
      nav.setPreference({ wave: id });
      // What sounds changes with it, when it is the wave.
      if (on) nav.playWave(fresh, id);
    } })));
  }

  return (
    <View style={[ui.hero, stacked && ui.stacked, { minHeight: stacked ? undefined : size }]}>
      <View style={[ui.copy, { width: copyWidth }]}>
        <Text accessibilityRole="header" accessibilityLabel="Tu onda" numberOfLines={stacked ? undefined : 1}
          style={[ui.title, { color: color.ink, fontSize: title, lineHeight: Math.round(title * 1.1) }]}>Tu <Text style={styles.italic}>onda</Text></Text>
        <Text style={[styles.muted, ui.text]}>{empty ? 'Se hace con lo que escuchas y guardas. Empieza por una canción que te guste.' : text}</Text>
        {empty ? <ActionButton strong icon="search" onPress={() => nav.selectTab('search')} style={ui.first}>Buscar música</ActionButton> : (
          <View style={ui.actions}>
            <PlayButton size={52} groove={false} icon={playing ? 'pause' : 'play'} onPress={start} label={playing ? 'Pausar tu onda' : on ? 'Reanudar tu onda' : 'Reproducir tu onda'} />
            <PressableScale accessibilityRole="button" accessibilityLabel={`Cómo es tu onda: ${label}`} accessibilityHint="Elige cuánta música nueva tiene" onPress={choose}
              hitSlop={4} style={[ui.kind, { backgroundColor: color.elevated }]}>
              <Ionicons accessible={false} name="options-outline" size={20} color={color.ink} />
            </PressableScale>
          </View>
        )}
      </View>
      <PressableScale accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden disabled={empty} onPress={on ? nav.openPlayer : start}
        scaleTo={reduceMotion ? 1 : .98} style={stacked ? ui.recordStacked : ui.record}>
        <Record track={on ? now?.track : cover} size={size} turning={playing && active} />
      </PressableScale>
    </View>
  );
}

// On a phone on its side the whole of it is seen, over the dock.
const lyingRecord = 196;

const ui = StyleSheet.create({
  hero: { justifyContent: 'center', marginBottom: spacing.lg },
  stacked: { flexDirection: 'column-reverse', gap: spacing.lg },
  copy: { gap: spacing.sm, zIndex: 1 },
  title: { ...type.display, letterSpacing: -1 },
  text: { marginTop: 0, maxWidth: 220 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  first: { marginTop: spacing.sm },
  kind: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  record: { position: 'absolute', end: 0 },
  recordStacked: { alignSelf: 'center' },
  arc: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
