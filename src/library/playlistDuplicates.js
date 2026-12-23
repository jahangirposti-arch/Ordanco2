import { recordingIndex } from '../playback/recordingIdentity.js';

/**
 * The positions of a playlist's repeated songs: the same entry twice, or the same recording from another catalog. The
 * first time a song appears stays.
 * @param {string[]} ids @param {(id: string) => { id: string }} trackFor
 */
export function repeatedPositions(ids, trackFor) {
  const seen = recordingIndex([]);
  const ownIds = new Set();
  const repeated = [];
  ids.forEach((id, position) => {
    const track = trackFor(id);
    if (ownIds.has(id) || (track?.title && seen.find(track))) repeated.push(position);
    else {
      ownIds.add(id);
      if (track?.title) seen.add(track);
    }
  });
  return repeated;
}

/** The playlist without its repeated songs. @param {string[]} ids @param {(id: string) => { id: string }} trackFor */
export function withoutRepeats(ids, trackFor) {
  const repeated = new Set(repeatedPositions(ids, trackFor));
  return repeated.size ? ids.filter((_, position) => !repeated.has(position)) : ids;
}
