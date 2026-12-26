/**
 * The pages one has been on, in order, to go back and forth among them as in a browser. A place is a section of the app with
 * the pages open in it (`stack`), and its `key` says which one it is.
 * @typedef {{ key: string, tab: string, stack: any[] }} Place
 * @typedef {{ list: Place[], at: number }} Trail `at` is the place one is on
 */
/** @type {Trail} */
export const emptyTrail = Object.freeze({ list: [], at: -1 });
const most = 60;

/** @param {string} tab @param {any[]} stack @returns {Place} */
export const placeOf = (tab, stack) => ({ key: `${tab}:${stack.map(entry => entry.page).join()}`, tab, stack });

/**
 * Being at a place. The one before or the one after is a step along the way, however one has come to it (Esc, a button of the
 * page, the way back); any other one goes on from here, and what was ahead is let go.
 * @param {Trail} trail @param {Place} place @returns {Trail}
 */
export function visit(trail, place) {
  const { list, at } = trail;
  for (const near of [at, at - 1, at + 1]) {
    if (list[near]?.key !== place.key) continue;
    if (near === at && list[near].stack === place.stack) return trail;
    return { list: list.map((entry, index) => (index === near ? place : entry)), at: near };
  }
  const next = [...list.slice(0, at + 1), place].slice(-most);
  return { list: next, at: next.length - 1 };
}

/**
 * The trail without the places that no longer are (a playlist that was deleted), for a step to always lead somewhere.
 * @param {Trail} trail @param {(place: Place) => boolean} alive @returns {Trail}
 */
export function pruned(trail, alive) {
  const kept = trail.list.map((place, index) => ({ place, index })).filter(({ place, index }) => index === trail.at || alive(place));
  if (kept.length === trail.list.length) return trail;
  return { list: kept.map(({ place }) => place), at: kept.findIndex(({ index }) => index === trail.at) };
}
