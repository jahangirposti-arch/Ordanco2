import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { selection } from '../components/haptics.js';
import { PressableScale, useClock } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, touch } from '../theme/tokens.js';
import { AudioOutputControl } from './audioOutput.js';

const toolHeight = 40;
const pairWidth = 58;
// Windows chooses by itself where the sound comes out.
const choosesOutput = Platform.OS !== 'web';

/** What is left of the sleep timer, as its button says it; null when there is none. */
function sleepText(sleep, now) {
  if (!sleep) return null;
  if (sleep.mode === 'track') return 'Al acabar';
  return `${Math.max(1, Math.ceil((sleep.endsAt - now) / 60_000))} min`;
}

/** A tool at one side: what it opens inside the player lights it up, and tapping it again closes it. */
function SideTool({ icon, label, selected, onPress }) {
  const { color } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={() => { selection(); onPress(); }}
      scaleTo={.9} hitSlop={6} style={[ui.side, selected && { backgroundColor: alpha(color.ink, .18) }]}>
      <Ionicons accessible={false} name={icon} size={23} color={selected ? color.accent : color.ink} />
    </PressableScale>
  );
}

/**
 * The tools at the foot of Now Playing: the queue and the lyrics at the sides and, between them, where it sounds and when
 * it stops, as the two halves of one pill. `pane` is the one open inside the player ('lyrics' or 'queue'). A timer that is
 * running shows what is left of it in place of its icon. `withQueue` is whether the queue is open beside the lyrics (DeskPlayer).
 */
export function PlayerTools({ audio, pane = null, withQueue = pane === 'queue', hasLyrics, onPage }) {
  const { color } = useFolioTheme();
  const { session, sleep } = audio;
  const now = useClock(sleep?.mode === 'time', 30_000);
  const open = id => onPage(pane === id ? 'player' : id);
  const timer = sleepText(sleep, now);
  const waiting = session.upNext.length;
  const half = { backgroundColor: alpha(color.ink, .18) };
  return (
    <View style={ui.row}>
      <SideTool icon="list" label={waiting ? `Cola, ${waiting} canciones` : 'Cola'} selected={withQueue} onPress={() => open('queue')} />
      <View style={ui.pair}>
        {choosesOutput ? <View style={[ui.half, ui.start, half]}><AudioOutputControl controlStyle={ui.output} /></View> : null}
        <PressableScale accessibilityRole="button" onPress={() => { selection(); onPage('sleep'); }} scaleTo={.94} hitSlop={{ top: 4, bottom: 4, right: 6 }}
          accessibilityLabel={!sleep ? 'Temporizador de apagado' : `Temporizador activo: ${sleep.mode === 'track' ? 'al terminar la canción' : timer.replace('min', 'minutos')}`}
          accessibilityState={{ selected: Boolean(sleep) }} style={[ui.half, choosesOutput ? ui.end : ui.alone, half, timer && ui.running]}>
          {timer ? <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[ui.timer, { color: color.accent }]}>{timer}</Text>
            : <Ionicons accessible={false} name="stopwatch-outline" size={22} color={color.ink} />}
        </PressableScale>
      </View>
      {hasLyrics ? <SideTool icon={pane === 'lyrics' ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'} label="Letra" selected={pane === 'lyrics'} onPress={() => open('lyrics')} />
        : <View style={ui.side} />}
    </View>
  );
}

const ui = StyleSheet.create({
  row: { height: toolHeight, width: '100%', maxWidth: 440, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  side: { width: 52, height: toolHeight, borderRadius: toolHeight / 2, alignItems: 'center', justifyContent: 'center' },
  pair: { flexDirection: 'row', gap: 2 },
  half: { width: pairWidth, height: toolHeight, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderCurve: 'continuous' },
  start: { borderTopLeftRadius: toolHeight / 2, borderBottomLeftRadius: toolHeight / 2 },
  end: { borderTopRightRadius: toolHeight / 2, borderBottomRightRadius: toolHeight / 2 },
  alone: { borderRadius: toolHeight / 2 },
  running: { width: 'auto', minWidth: pairWidth, paddingHorizontal: 12 },
  timer: { fontSize: 13, lineHeight: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  // The system's button only answers inside its own frame.
  output: { width: pairWidth, height: touch.min },
});
