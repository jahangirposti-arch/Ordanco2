import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useHandlers } from '../app/useHandlers.js';
import { getMusicProvider } from '../catalog/musicProvider.js';
import { selection } from '../components/haptics.js';
import { PressableScale } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, curves, durations, springs } from '../theme/tokens.js';
import { LoadingRing } from './LoadingRing.js';
import { playFrom } from './lyricLines.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { PlaybackTimeline } from './PlaybackTimeline.js';
import { rateText } from './rateText.js';
import { useChorus } from './useChorus.js';
import { usePlaybackTime } from './usePlaybackTime.js';

const livePulse = {
  animationName: { from: { opacity: 1, transform: [{ scale: 1 }] }, to: { opacity: .35, transform: [{ scale: .8 }] } },
  animationDuration: 900, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out',
};

/** A live broadcast has no length or position, so the timeline becomes a live marker. */
function LiveIndicator({ playing }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  return (
    <View accessible accessibilityRole="text" accessibilityLabel="Emisión en directo" style={ui.live}>
      <View style={[ui.liveTrack, { backgroundColor: color.ink + '2E' }]} />
      <View style={ui.liveRow}>
        <Animated.View style={[ui.liveDot, { backgroundColor: color.danger }, playing && !reduceMotion && livePulse]} />
        <Text style={[styles.overline, { color: color.ink }]}>En directo</Text>
      </View>
    </View>
  );
}

/** "Opus 141 kbps · HLS" as the badge writes it: "OPUS • 141 kbps • HLS". */
function badgeText(label) {
  const [first, ...rest] = String(label ?? '').split(' · ');
  const codec = /^([A-Za-z0-9-]+)(\s.*)?$/.exec(first);
  const head = codec ? codec[1].toUpperCase() + (codec[2] ? ' •' + codec[2] : '') : first;
  return [head, ...rest].filter(Boolean).join(' • ');
}

function Badge({ icon, children, label }) {
  const { color } = useFolioTheme();
  return (
    <View accessible accessibilityLabel={label} style={[ui.badge, { backgroundColor: alpha(color.ink, .12) }]}>
      {icon ? <Ionicons accessible={false} name={icon} size={10} color={color.soft} /> : null}
      <Text style={[ui.badgeText, { color: color.soft }]} numberOfLines={1}>{children}</Text>
    </View>
  );
}

/** Between the two times: "MIX" while songs blend into each other, the speed when it is not the usual one, and the format of what plays. */
function SourceBadges({ track, format, crossfade, rate }) {
  const local = getMusicProvider(track)?.capabilities?.localPlayback;
  const text = format?.label ? badgeText(format.label) + (format.lossless ? ' • Sin pérdida' : '') : local ? 'En el dispositivo' : '';
  if (!(crossfade > 0) && !text && rate === 1) return null;
  return (
    <View style={ui.badges}>
      {crossfade > 0 ? <Badge icon="shuffle" label={`Fundido entre canciones de ${crossfade} segundos`}>MIX</Badge> : null}
      {rate === 1 ? null : <Badge label={`Velocidad de reproducción: ${rateText(rate)}`}>{rateText(rate)}</Badge>}
      {text ? <Badge label={`Fuente: ${text.replace(/ • /g, ', ')}`}>{text}</Badge> : null}
    </View>
  );
}

/** The timeline, following every report of the player without re-rendering the rest of the screen, with the chorus marked on it. */
export function LiveTimeline({ audio, ...timeline }) {
  const { currentTime } = usePlaybackTime(audio);
  const chorus = useChorus(audio);
  const { onPart } = useHandlers({ onPart: seconds => { selection(); playFrom(audio, seconds); } });
  return <PlaybackTimeline currentTime={currentTime} parts={chorus} onPart={onPart} {...timeline} />;
}

/** Previous, play and next as plain filled glyphs, with no disc around them. */
function TransportButton({ label, onPress, disabled = false, busy, size, children }) {
  const { styles } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress}
      scaleTo={.88} hitSlop={8} style={[ui.transportButton, { width: size, height: size }, disabled && styles.disabled]}>
      {children}
    </PressableScale>
  );
}

/** Previous (`direction` -1) or next (1): its arrows give a short push towards where the queue goes. */
function SkipButton({ direction, label, glyph, disabled, onSkip }) {
  const { color, reduceMotion } = useFolioTheme();
  const push = useSharedValue(0);
  const pushed = useAnimatedStyle(() => ({ transform: [{ translateX: push.get() }] }));
  return (
    <TransportButton label={label} size={glyph + 24} disabled={disabled} onPress={() => {
      selection();
      if (!reduceMotion) push.set(withSequence(withTiming(direction * 7, { duration: durations.press, easing: curves.easeOut }), withSpring(0, springs.snap)));
      onSkip(direction);
    }}>
      <Animated.View style={pushed}>
        <Ionicons accessible={false} name={direction > 0 ? 'play-forward' : 'play-back'} size={glyph} color={color.ink} />
      </Animated.View>
    </TransportButton>
  );
}

/** How much taller the controls are with the larger buttons of Ajustes › Accesibilidad. */
export const bigTransport = 14;

/** The timeline and the three controls of Now Playing. Shuffle and repeat are at the head of the queue, whose order they change. */
export function Transport({ audio, compact, crossfade }) {
  const { color, bigControls } = useFolioTheme();
  const { status, session, canSeek, canNext, seekTo, skip, playIcon, playLabel, togglePlayback, track, format, rate = 1 } = audio;
  const larger = bigControls ? bigTransport : 0;
  const glyph = (compact ? 36 : 42) + larger;
  const play = (compact ? 44 : 50) + larger;
  return (
    <View style={ui.transport}>
      {track?.live ? <LiveIndicator playing={status.playing} />
        : <LiveTimeline key={session.revision} audio={audio} duration={status.duration} revision={session.revision} canSeek={canSeek} onSeek={seekTo}
          center={<SourceBadges track={track} format={format} crossfade={crossfade} rate={rate} />} />}
      <View style={[ui.controls, compact && ui.controlsCompact]}>
        <SkipButton direction={-1} label="Canción anterior" glyph={glyph} onSkip={skip} />
        <TransportButton label={playLabel} busy={status.isBuffering} size={play + 24} onPress={() => { selection(); togglePlayback(); }}>
          <LoadingRing active={status.isBuffering} size={play + 22} width={3} />
          <PlaybackIcon filled name={playIcon} size={play} color={color.ink} />
        </TransportButton>
        <SkipButton direction={1} label="Canción siguiente" glyph={glyph} disabled={!canNext} onSkip={skip} />
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  transport: { gap: 12 },
  badges: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 18, paddingHorizontal: 6, borderRadius: 5, flexShrink: 1 },
  badgeText: { fontSize: 10, lineHeight: 13, fontWeight: '700', letterSpacing: .3, fontVariant: ['tabular-nums'], includeFontPadding: false },
  controls: { width: '100%', maxWidth: 304, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  controlsCompact: { maxWidth: 268 },
  transportButton: { alignItems: 'center', justifyContent: 'center' },
  // As tall as the timeline it stands for.
  live: { minHeight: 52, justifyContent: 'center', gap: 10 },
  liveTrack: { height: 9, borderRadius: 5 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
});
