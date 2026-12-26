/**
 * Songs chosen as the files of a computer are: `tracks` are the chosen ones, `pool` the list they are being chosen from, and
 * `anchor` the song that one with Mayús is reached from.
 * @typedef {{ tracks: Map<string, any>, pool?: any[], anchor?: string }} Picked
 */

/**
 * After a click on `track`, a song of the list `order`: with Ctrl it is added or taken out (`many`), with Mayús they are all from
 * the last one to this one (`range`), and with nothing it is this one alone.
 * @param {Picked | null} before @param {any} track @param {any[]} order @param {{ many?: boolean, range?: boolean }} [how] @returns {Picked}
 */
export function pick(before, track, order, { many = false, range = false } = {}) {
  const from = range && before ? order.findIndex(entry => entry.id === before.anchor) : -1;
  const to = order.findIndex(entry => entry.id === track.id);
  if (before && from >= 0 && to >= 0) {
    const tracks = new Map(many ? before.tracks : []);
    for (const entry of order.slice(Math.min(from, to), Math.max(from, to) + 1)) tracks.set(entry.id, entry);
    return { tracks, pool: order, anchor: before.anchor };
  }
  const tracks = new Map(before && (many || range) ? before.tracks : []);
  if (!(many && tracks.delete(track.id))) tracks.set(track.id, track);
  return { tracks, pool: order, anchor: track.id };
}

/** The chosen songs as they come in their list, whatever the order they were chosen in. @param {Picked} picked */
export function inOrder({ tracks, pool = [] }) {
  const here = pool.filter(entry => tracks.has(entry.id));
  const known = new Set(here.map(entry => entry.id));
  return [...here, ...[...tracks.values()].filter(entry => !known.has(entry.id))];
}

/**
 * The songs of a playlist after some of them are dropped before `before`, or at the end without it. They keep their own order.
 * @param {string[]} ids @param {string[]} moving @param {string | null} before
 */
export function movedIds(ids, moving, before) {
  const going = new Set(moving);
  let at = before === null ? ids.length : ids.indexOf(before);
  if (at < 0) at = ids.length;
  // Dropped on one of themselves, they go before the next one that stays.
  while (at < ids.length && going.has(ids[at])) at += 1;
  const rest = ids.filter(id => !going.has(id));
  const place = at < ids.length ? rest.indexOf(ids[at]) : rest.length;
  return [...rest.slice(0, place), ...ids.filter(id => going.has(id)), ...rest.slice(place)];
}
