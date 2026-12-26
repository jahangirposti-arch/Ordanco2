import { songAt, songsInSight, tapOf } from './songRows.js';

/** What a row scrolls in. @param {Element} node */
function boxOf(node) {
  for (let at = node.parentElement; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return document.body;
}

/**
 * The arrows go from row to row, in the list that has the keyboard or, if none has it, among the songs of the page. Gives the
 * songs it leaves and goes to, or null where there is nothing to go to.
 * @param {1 | -1} delta
 */
export function stepRow(delta) {
  // A row of the library that was clicked opened a page, and the arrows go to that page.
  const byKeys = document.documentElement.dataset.tabbing !== undefined;
  const from = /** @type {HTMLElement | null} */ (document.activeElement?.closest(byKeys ? '[data-row]' : '[data-song]') ?? null);
  let to = null;
  if (from?.isConnected && from.getBoundingClientRect().height) {
    const box = boxOf(from);
    const { top, bottom } = box.getBoundingClientRect();
    // A list draws some rows out of sight, and keeps others far away for later.
    const rows = [...box.querySelectorAll('[data-row]')].map(node => ({ node, place: node.getBoundingClientRect() }))
      .filter(({ node, place }) => node === from || (place.height > 0 && place.bottom > top - 400 && place.top < bottom + 400 && boxOf(node) === box && tapOf(node)))
      .sort((a, b) => a.place.top - b.place.top || a.place.left - b.place.left);
    to = rows[rows.findIndex(({ node }) => node === from) + delta]?.node ?? null;
    if (!to) return null;
  } else {
    const songs = songsInSight();
    to = (songs.find(({ node }) => node.querySelector('[data-songtap][aria-pressed="true"]')) ?? (delta > 0 ? songs[0] : songs.at(-1)))?.node ?? null;
  }
  const tap = to && tapOf(to);
  if (!to || !tap) return null;
  // Who goes by the keyboard sees where they are (desktop/bridge/surface.js).
  document.documentElement.dataset.tabbing = '';
  tap.focus({ preventScroll: true });
  to.scrollIntoView({ block: 'nearest' });
  return { from: songAt(from), to: songAt(to) };
}
