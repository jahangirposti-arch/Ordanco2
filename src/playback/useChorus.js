import { useMemo } from 'react';
import { chorusParts, mayHaveLyrics } from './lyricLines.js';
import { useLyrics } from './LyricsView.js';

const noLines = [];

/** The parts of the current song where its chorus is sung, once its timed lyrics tell where. */
export function useChorus(audio) {
  const { track, status } = audio;
  // The search tells versions of a song apart by how long they are.
  const lyrics = useLyrics(track, audio, mayHaveLyrics(track) && Boolean(track.duration || status.duration > 0));
  return useMemo(() => chorusParts(lyrics.data?.lines ?? noLines), [lyrics.data]);
}
