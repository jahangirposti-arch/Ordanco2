import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { Artwork } from '../components/Artwork.js';
import { SegmentedControl } from '../components/Controls.js';
import { playsFromYouTube } from '../services/youtubeData.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { bandCount, createAnalyser, windowsOf } from './spectrum.js';

const looks = [{ id: 'bars', label: 'Barras' }, { id: 'wave', label: 'Onda' }, { id: 'circle', label: 'Círculo' }];
const stageHeight = 220;
const coverSize = 108;
const spoke = 40;
// Without a single sample after this long playing, the song cannot be analysed.
const patience = 3500;
const bands = Array.from({ length: bandCount }, (_, index) => index);
const rest = { levels: bands.map(() => 0), wave: bands.map(() => 0), bass: 0 };

const subscribeToApp = listener => {
  const subscription = AppState.addEventListener('change', listener);
  return () => subscription.remove();
};
const appInFront = () => AppState.currentState === 'active';

/** Whether this device lends the sound at all. Android only does with the microphone permission, which the app does not ask for. */
export const canAnalyse = Platform.OS !== 'android';

/** Whether the sound of what plays can be analysed: not that of an HLS stream, which is how YouTube's songs reach iOS. */
export function analysable(audio) {
  const { track, format, videoMode } = audio;
  if (!canAnalyse || !track || videoMode) return false;
  return format ? !/HLS/.test(format.label) : !playsFromYouTube(track);
}

/** The analysis of the sound while `on`, as a shared value, and whether any has arrived. */
function useSound(sampleAudio, on) {
  const block = useSharedValue(null);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    const analyse = createAnalyser();
    let id = 0;
    return sampleAudio(({ channels }) => {
      const samples = channels?.[0]?.frames;
      if (!samples?.length) return;
      block.set({ id: ++id, seconds: samples.length / 44_100, moments: windowsOf(samples.length).map(start => analyse(samples, start)) });
      if (id === 1) setHeard(true);
    });
  }, [block, on, sampleAudio]);
  return { block, heard };
}

/**
 * The heights being drawn, from 0 to 1, and the bass. A frame follows the moment of the block that is sounding, rising
 * quickly and falling slowly, and goes back to rest when no more sound arrives.
 */
function useMotion(block, running, wave) {
  const heights = useSharedValue(rest.levels);
  const bass = useSharedValue(0);
  const shown = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    const seconds = Math.min(.1, (timeSincePreviousFrame ?? 16) / 1000);
    const sound = block.get();
    if (sound && sound.id !== shown.get()) {
      shown.set(sound.id);
      elapsed.set(0);
    } else elapsed.set(elapsed.get() + seconds);
    const over = !sound || elapsed.get() > sound.seconds + .2;
    const moment = over ? rest : sound.moments[Math.min(sound.moments.length - 1, Math.floor(elapsed.get() / sound.seconds * sound.moments.length))];
    const rise = 1 - Math.exp(-seconds / .03);
    const fall = 1 - Math.exp(-seconds / .16);
    const target = wave ? moment.wave : moment.levels;
    heights.set(heights.get().map((height, index) => {
      const to = Math.abs(target[index]);
      return height + (to - height) * (to > height ? rise : fall);
    }));
    bass.set(bass.get() + (moment.bass - bass.get()) * (moment.bass > bass.get() ? rise : fall));
  }, false);
  useEffect(() => {
    if (running) {
      frame.setActive(true);
      return undefined;
    }
    // Long enough to come to rest; then no frame is drawn.
    const settle = setTimeout(() => frame.setActive(false), 1200);
    return () => clearTimeout(settle);
  }, [frame, running]);
  return { heights, bass };
}

const Bar = React.memo(function Bar({ index, heights, tint }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: stageHeight * (1 - Math.max(.02, heights.get()[index])) }] }));
  return <View style={ui.column}><Animated.View style={[ui.bar, { backgroundColor: tint }, style]} /></View>;
});

const Crest = React.memo(function Crest({ index, heights, tint }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(.025, heights.get()[index]) }] }));
  return <View style={ui.column}><Animated.View style={[ui.crest, { backgroundColor: tint }, style]} /></View>;
});

/** One band on both halves of the ring: low sounds at the top, high ones at the foot. */
const Spoke = React.memo(function Spoke({ index, heights, tint }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: .06 + .94 * heights.get()[index] }] }));
  const angle = (index + .5) / bandCount * 180;
  return [angle, -angle].map(turn => (
    <View key={turn} style={[ui.spoke, { transform: [{ rotate: `${turn}deg` }] }]}>
      <Animated.View style={[ui.ray, { backgroundColor: tint }, style]} />
    </View>
  ));
});

/**
 * The sound of the song, drawn as it plays. Only real analysis moves it: when the sound cannot be read it says so
 * instead of pretending.
 */
export function Visualizer({ audio }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const { track, status, sampleAudio } = audio;
  const [look, setLook] = useState('bars');
  const inFront = useSyncExternalStore(subscribeToApp, appInFront);
  const playing = status.playing && inFront;
  const { block, heard } = useSound(sampleAudio, playing && !reduceMotion);
  const { heights, bass } = useMotion(block, playing && heard, look === 'wave');
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!playing || heard || reduceMotion) return undefined;
    const timer = setTimeout(() => setLate(true), patience);
    return () => clearTimeout(timer);
  }, [heard, playing, reduceMotion]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: 1 + bass.get() * .09 }] }));

  if (reduceMotion) return <Text style={styles.muted}>Con Reducir movimiento activado, el visualizador no se muestra.</Text>;
  if (late && !heard) return <Text style={styles.muted}>iOS no permite analizar el sonido de esta canción, así que no hay visualizador.</Text>;
  const tint = color.accent;
  return (
    <View style={ui.panel}>
      <View accessible accessibilityRole="image" accessibilityLabel="Visualizador del sonido" style={[ui.stage, { backgroundColor: alpha(color.ink, .06) }]}>
        {look === 'circle' ? <>
          {bands.map(index => <Spoke key={index} index={index} heights={heights} tint={tint} />)}
          <Animated.View style={pulse}><Artwork track={track} size={coverSize} radius={coverSize / 2} /></Animated.View>
        </> : (
          <View style={ui.row}>
            {bands.map(index => look === 'wave' ? <Crest key={index} index={index} heights={heights} tint={tint} />
              : <Bar key={index} index={index} heights={heights} tint={tint} />)}
          </View>
        )}
      </View>
      <SegmentedControl items={looks} value={look} onChange={setLook} label="Aspecto del visualizador" />
    </View>
  );
}

const reach = coverSize / 2 + 12 + spoke;

const ui = StyleSheet.create({
  panel: { gap: 12 },
  stage: { height: stageHeight, borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  row: { ...StyleSheet.absoluteFill, flexDirection: 'row', paddingHorizontal: 16, gap: 4 },
  column: { flex: 1, height: stageHeight, justifyContent: 'center', overflow: 'hidden' },
  bar: { height: stageHeight, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  crest: { height: stageHeight * .86, borderRadius: 4 },
  spoke: { position: 'absolute', width: 4, height: reach * 2, alignItems: 'center' },
  ray: { width: 4, height: spoke, borderRadius: 2, transformOrigin: 'bottom' },
});
