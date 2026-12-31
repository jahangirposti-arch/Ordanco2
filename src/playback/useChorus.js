import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getMostReplayed } from '../services/mostReplayed.js';
import { soundingVideoId } from '../services/youtubeData.js';
import { chorusParts, replayedPart } from './chorusParts.js';
import { mayHaveLyrics } from './lyricLines.js';
import { useLyrics } from './LyricsView.js';

const noLines = [];
const noParts = [];

/** How much each moment of an upload is played again. It does not change while the app is open. */
export const mostReplayedQuery = videoId => ({ queryKey: ['most-replayed', videoId], staleTime: Infinity, gcTime: 30 * 60_000, retry: false, queryFn: ({ signal }) => getMostReplayed(videoId, { signal }) });

/** The parts of the current song where its chorus is sung, once its timed lyrics tell where; without them, the part that is played again most. */
export function useChorus(audio) {
  const { track, status } = audio;
  const sung = mayHaveLyrics(track);
  // The search tells versions of a song apart by how long they are.
  const lyrics = useLyrics(track, audio, sung && Boolean(track.duration || status.duration > 0));
  const parts = useMemo(() => chorusParts(lyrics.data?.lines ?? noLines, track?.title), [lyrics.data, track?.title]);
  const videoId = track && !track.live && !audio.format?.excerpt ? soundingVideoId(track) : null;
  const replayed = useQuery({ ...mostReplayedQuery(videoId), enabled: Boolean(videoId) && sung && lyrics.isFetched && !parts.length });
  const heard = useMemo(() => (replayed.data ? replayedPart(replayed.data) : noParts), [replayed.data]);
  return parts.length ? parts : heard;
}
