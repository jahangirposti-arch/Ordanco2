import { recordingIndex } from '../playback/recordingIdentity.js';
import { playlistUrl } from '../services/playlistImport.js';
import { isSameSong, matchWords } from '../services/youtubeMusic.js';

/**
 * Importing the same playlist again adds what is new in it to the one already in the library. `source` is what an
 * imported playlist remembers of where it came from: its link, or the name of its file or of the playlist shared.
 */
export function importSource({ link, shared, name }) {
  if (link) return playlistUrl(link);
  return shared ? 'ondarco:' + shared.title : 'archivo:' + name;
}

/**
 * The playlist an import would bring again: the one from the same source, for certain; or one with the same name
 * whose origin is unknown, as those imported by earlier versions, which the listener is asked about.
 * @returns {{ list: any, certain: boolean } | null}
 */
export function importedBefore(lists, source, title) {
  const same = lists.find(list => list.source === source);
  if (same) return { list: same, certain: true };
  const name = title.trim().slice(0, 60).toLowerCase();
  const alike = lists.find(list => !list.source && list.title.trim().toLowerCase() === name);
  return alike ? { list: alike, certain: false } : null;
}

/** Of the songs ready to play, those the playlist does not have. */
export function newTracks(found, tracks) {
  const index = recordingIndex(tracks);
  return found.filter(track => !index.find(track));
}

/** Of the songs still to be looked for (title, artist and length), those the playlist does not have: asking for the rest is spared. */
export function newSongs(songs, tracks) {
  const byTitle = new Map();
  for (const track of tracks) {
    const key = matchWords(track.title);
    if (byTitle.has(key)) byTitle.get(key).push(track);
    else byTitle.set(key, [track]);
  }
  return songs.filter(song => !byTitle.get(matchWords(song.title))?.some(track => isSameSong(song, track)));
}
