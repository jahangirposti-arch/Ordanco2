/**
 * The songs of the player go by as on a reel: the one that plays has the one before it on one side and the next one on the
 * other. `at` is where the one that plays is, and it only grows and shrinks as the listener goes forward and back, so a song
 * already on the reel never changes place. A song that has nothing to do with the one before it starts another `line`.
 *
 * @typedef {{ current: { id: string } | null, history: { id: string }[], upNext: any[], order?: any[], repeat?: string, shuffle?: boolean }} Session
 * @typedef {{ line: number, at: number, id?: string, before?: string }} Reel
 * @typedef {{ key: string, line: string | number, at: number, track: any, current: boolean }} ReelSong
 */

/** @param {Session} session @returns {Reel} */
export function firstReel({ current, history }) {
  return { line: 0, at: 0, id: current?.id, before: history.at(-1)?.id };
}

/** Where the reel is once the session has changed: the same object while it has not moved. @param {Reel} reel @param {Session} session @returns {Reel} */
export function reelAfter(reel, { current, history }) {
  const id = current?.id;
  const before = history.at(-1)?.id;
  if (id === reel.id && before === reel.before) return reel;
  let { line, at } = reel;
  if (id !== reel.id) {
    if (reel.id !== undefined && before === reel.id) at += 1;
    else if (id !== undefined && id === reel.before) at -= 1;
    else line += 1;
  }
  return { line, at, id, before };
}

/** The song on each side of the one that plays, or nothing when it is not known: a recommendation is only looked for at the end. @param {Session} session */
export function besides({ history, upNext, order = [], repeat, shuffle }) {
  return { previous: history.at(-1) ?? null, next: upNext[0] ?? (repeat === 'all' && !shuffle ? order[0] : null) ?? null };
}

/**
 * The songs that are on the reel, from the one before to the next one. `alone` is only the one that plays, each on a line of its own.
 * @param {{ line: number, at: number }} reel @param {Session} session @param {boolean} [alone] @returns {ReelSong[]}
 */
export function songsOnReel({ line, at }, session, alone = false) {
  const { current } = session;
  if (!current) return [];
  const { previous, next } = alone ? { previous: null, next: null } : besides(session);
  return [{ at: at - 1, track: previous }, { at, track: current }, { at: at + 1, track: next }].filter(({ track }) => track)
    .map(song => ({ ...song, key: line + ':' + song.at, line: alone ? line + ':' + at : line, current: song.at === at }));
}

/** A song that has none beside it, for a cover that is drawn as those of the reel. @param {any} track @returns {ReelSong[]} */
export const loneSong = track => [{ key: String(track.id), line: String(track.id), at: 0, track, current: true }];
