import React, { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTrackEntrance } from '../components/motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { deskColumns } from '../theme/layout.js';
import { motion, spacing } from '../theme/tokens.js';
import { LyricsView } from './LyricsView.js';
import { mayHaveLyrics } from './lyricLines.js';
import { Controls } from './PlayerScreen.js';
import { ArtworkStage, ImmersiveStage } from './PlayerStage.js';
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

/** One of the columns, at `x` from the start of the window. What it leaves free is of what is behind it, if it is `through`. */
function Column({ x, width, open = true, still, through = false, children }) {
  return (
    <Animated.View pointerEvents={through ? 'box-none' : open ? 'auto' : 'none'} accessibilityElementsHidden={!open}
      style={[ui.column, { width, opacity: open ? 1 : 0, transform: [{ translateX: x }] }, still ? ui.still : ui.moves]}>
      {children}
    </Animated.View>
  );
}

/**
 * Now Playing in the window of a computer: the cover over its title and its controls and, beside it, the lyrics or the queue
 * (`pane`). In a wide window the queue also has a column of its own past the lyrics, which its tool takes away and brings back.
 * Alone, the song is in the middle. `queueBeside` is whether that column is open.
 *
 * With `whole` its cover fills the window, behind all of it (WholeCover): the controls are on its foot, and it is dragged sideways
 * (`swipe`) to change the song.
 */
export function DeskPlayer({ audio, layout, saved, editable, onSave, onOpenCreator, onPage, coverRef, onOptions, crossfade, volume, pane, renderQueue, queueBeside, onQueueBeside, whole = false, swipe }) {
  const { reduceMotion } = useFolioTheme();
  const { width } = useWindowDimensions();
  const { track, session } = audio;
  const { playerPanelWidth: song, deskPaneWidth: side, deskQueueWidth: third } = layout;
  const [entering, markSwipe] = useTrackEntrance(session.revision);
  const lyrics = pane === 'lyrics';
  const both = lyrics && third > 0;
  const queue = pane === 'queue' || (both && queueBeside);
  const lyricsDrawn = useLeaving(lyrics);
  const queueDrawn = useLeaving(queue);
  const { start, lyricsAt, queueAt, queueWidth } = deskColumns(layout, width, { lyrics, queue });
  const open = id => {
    // From the lyrics, the tool of the queue only asks for its column.
    if (id === 'queue' && both) onQueueBeside(!queueBeside);
    else onPage(id);
  };
  return (
    <View style={ui.deck}>
      {whole ? <View style={StyleSheet.absoluteFill}><ImmersiveStage audio={audio} swipe={swipe} markSwipe={markSwipe} compact={false} /></View> : null}
      <Column x={start} width={song} still={reduceMotion} through={whole}>
        <View pointerEvents="box-none" style={[ui.song, whole && ui.onFoot]}>
          {whole ? null : <View style={ui.cover}><ArtworkStage audio={audio} size={layout.playerArtSize} coverRef={coverRef} entering={entering} markSwipe={markSwipe} /></View>}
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
  onFoot: { justifyContent: 'flex-end' },
  cover: { alignItems: 'center', marginBottom: spacing.md },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  copy: { flex: 1, minWidth: 0, gap: 2 },
});
