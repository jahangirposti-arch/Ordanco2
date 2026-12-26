/**
 * The songs that are drawn, by the element of their row, for what a mouse and a keyboard do with them: which one is under the
 * pointer, and the list it belongs to. Nothing is drawn again because of it.
 * @typedef {{ node: HTMLElement, track: any, order: any[] }} SongRow
 */
/** @type {WeakMap<Element, { track: any, order: any[] }>} */
const rows = new WeakMap();

/** The `ref` of the row of a song. @param {any} track @param {any[]} order */
export const songRow = (track, order) => (/** @type {any} */ node) => { if (node) rows.set(node, { track, order }); };

/** The song that `target` is part of. @param {EventTarget | null} target @returns {SongRow | null} */
export function songAt(target) {
  const node = target instanceof Element ? /** @type {HTMLElement | null} */ (target.closest('[data-song]')) : null;
  const song = node ? rows.get(node) : null;
  return node && song ? { node, ...song } : null;
}

/** What is pressed of a row to play its song, and what the keyboard goes to. @param {Element} row */
export const tapOf = row => /** @type {HTMLElement | null} */ (row.matches('[role="button"], [role="checkbox"]') ? row : row.querySelector('[role="button"], [role="checkbox"]'));

/** Whether a row is in sight, and not behind the page that is over it. @param {Element} node */
function inSight(node) {
  const { left, top, width, height } = node.getBoundingClientRect();
  if (!height || top + height / 2 < 0 || top + height / 2 > innerHeight) return false;
  const over = document.elementFromPoint(left + width / 3, top + height / 2);
  return over !== null && node.contains(over);
}

/** The songs in sight, from the first one down. @returns {SongRow[]} */
export function songsInSight() {
  return [...document.querySelectorAll('[data-song]')].filter(inSight).map(node => /** @type {SongRow} */ (songAt(node))).filter(Boolean)
    .sort((a, b) => a.node.getBoundingClientRect().top - b.node.getBoundingClientRect().top);
}

/** The songs of the page: of the lists in sight, the longest. */
export function songsOfPage() {
  return songsInSight().reduce((/** @type {any[]} */ longest, { order }) => (order.length > longest.length ? order : longest), []);
}

/** The song that has the keyboard, if it was reached with it. */
export function songWithKeys() {
  return document.documentElement.dataset.tabbing === undefined ? null : songAt(document.activeElement);
}
