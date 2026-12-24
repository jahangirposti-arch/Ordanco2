import { createContext, use, useMemo } from 'react';
import { recordingIndex } from './recordingIdentity.js';

/**
 * @typedef {import('../library/listeningLibrary.js').FolioTrack} FolioTrack
 * @typedef {{ track: FolioTrack | null, order: FolioTrack[], playing: boolean, toggle: () => void }} Playing
 */

/** What is playing, for the pages that show it. Not where in the song it is: that changes too often for a context. */
export const NowPlaying = createContext(/** @type {Playing | null} */ (null));

/**
 * Whether what plays was started from some songs, given as their recordingIndex: they hold the first one of its queue, and
 * the one that sounds unless it is a recommendation. A song they share with another playlist is not enough, and "Tu onda"
 * takes its songs from everywhere: it comes from none of them.
 * @param {Playing | null} now @param {{ find: (track: FolioTrack) => FolioTrack | undefined }} songs
 */
export function playsFrom(now, songs) {
  if (!now?.track || !now.order.length || now.order[0].wave || !songs.find(now.order[0])) return false;
  return Boolean(now.track.recommended || songs.find(now.track));
}

/**
 * The play button of a list of songs: it pauses and goes on with what is playing when it comes from them, else it starts them.
 * @param {FolioTrack[]} tracks @param {() => void} start
 */
export function usePlayButton(tracks, start) {
  const now = use(NowPlaying);
  const songs = useMemo(() => recordingIndex(tracks), [tracks]);
  const here = playsFrom(now, songs);
  return { playing: here && Boolean(now?.playing), onPress: here && now ? now.toggle : start };
}
