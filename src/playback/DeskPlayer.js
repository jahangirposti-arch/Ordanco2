import React, { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTrackEntrance } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { deskGap } from '../theme/layout.js';
import { motion, spacing } from '../theme/tokens.js';
import { LyricsView } from './LyricsView.js';
import { mayHaveLyrics } from './lyricLines.js';
import { Controls } from './PlayerScreen.js';
import { ArtworkStage } from './PlayerStage.js';
import { SongTitle, SoundChip, TrackActions } from './SongHeading.js';

// The columns make room for each other in this long, and what closes stays drawn until then.
const moving = 420;

/** What stays drawn a little longer than it is open, so that it leaves instead of being cut. */
function useLeaving(open) {
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  useEffect(() => {
    if (open) return undefined;
    const gone = setTimeout(setDrawn, moving, false);
    return () => clearTimeout(gone);
  }, [open]);
  return drawn;
}

/** One of the columns, at `x` from the start of the window. */
function Column({ x, width, open = true, still, children }) {
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open}
      style={[ui.column, { width, opacity: open ? 1 : 0, transform: [{ translateX: x }] }, still ? ui.still : ui.moves]}>
      {children}
    </Animated.View>
  );
}

/**
 * Now Playing in the window of a computer: the cover over its title and its controls and, beside it, the lyrics or the queue
 * (`pane`). In a wide window the queue also has a column of its own past the lyrics, which its tool takes away and brings back.
 * Alone, the song is in the middle.
 */
export function DeskPlayer({ audio, layout, saved, editable, onSave, onOpenCreator, onPage, coverRef, onOptions, crossfade, volume, pane, renderQueue }) {
  const { reduceMotion } = useFolioTheme();
  const { width } = useWindowDimensions();
  const { track, session } = audio;
  const { playerPanelWidth: song, deskPaneWidth: side, deskQueueWidth: third } = layout;
  const [entering, markSwipe] = useTrackEntrance(session.revision);
  const [beside, setBeside] = useState(true);
  const lyrics = pane === 'lyrics';
  const both = lyrics && third > 0;
  const queue = pane === 'queue' || (both && beside);
  const lyricsDrawn = useLeaving(lyrics);
  const queueDrawn = useLeaving(queue);
  const queueWidth = both ? third : side;
  // All that is open, in the middle of the window.
  const taken = song + (lyrics ? deskGap + side : 0) + (queue ? deskGap + queueWidth : 0);
  const start = Math.round((width - taken) / 2);
  const lyricsAt = start + song + deskGap;
  const queueAt = lyricsAt + (lyrics ? side + deskGap : 0);
  const open = id => {
    // From the lyrics, the tool of the queue only asks for its column.
    if (id === 'queue' && both) setBeside(shown => !shown);
    else onPage(id);
  };
  return (
    <View style={ui.deck}>
      <Column x={start} width={song} still={reduceMotion}>
        <View style={ui.song}>
          <View style={ui.cover}><ArtworkStage audio={audio} size={layout.playerArtSize} coverRef={coverRef} entering={entering} markSwipe={markSwipe} /></View>
          <SoundChip audio={audio} onPress={() => onPage('sound')} />
          <View style={ui.title}>
            <Animated.View key={track.id} entering={entering} style={ui.copy}><SongTitle track={track} compact={false} onOpenCreator={onOpenCreator} /></Animated.View>
            <TrackActions track={track} saved={saved} editable={editable} onSave={onSave} onOptions={onOptions} />
          </View>
          <Controls audio={audio} layout={layout} compact={false} crossfade={crossfade} volume={volume} pane={pane} withQueue={queue} onPage={open} />
        </View>
      </Column>
      <Column x={lyricsAt + (lyrics || reduceMotion ? 0 : 36)} width={side} open={lyrics} still={reduceMotion}>
        {lyricsDrawn && mayHaveLyrics(track) ? <LyricsView key={track.id} track={track} audio={audio} padding={0} /> : null}
      </Column>
      <Column x={queueAt + (queue || reduceMotion ? 0 : 36)} width={queueWidth} open={queue} still={reduceMotion}>
        {queueDrawn ? renderQueue(spacing.sm, 0) : null}
      </Column>
    </View>
  );
}

const ui = StyleSheet.create({
  deck: { flex: 1, overflow: 'hidden' },
  column: { position: 'absolute', top: 0, bottom: spacing.lg, left: 0 },
  moves: { transitionProperty: ['transform', 'opacity'], transitionDuration: moving, transitionTimingFunction: motion.cssEaseOut },
  still: { transitionProperty: 'opacity', transitionDuration: 160 },
  song: { flex: 1, justifyContent: 'center', gap: spacing.sm },
  cover: { alignItems: 'center', marginBottom: spacing.md },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  copy: { flex: 1, minWidth: 0, gap: 2 },
});
