/**
 * What a menu holds, and how tall that makes it.
 *
 * @typedef {{ icon: string, label: string, onPress?: () => void, items?: () => MenuEntries, short?: string, value?: string, hint?: string,
 *   active?: boolean, chosen?: boolean, destructive?: boolean, disabled?: boolean }} MenuItem
 *   `icon` is one of Ionicons. `chosen` is the one of several that is in force, which has a tick, and `value` what an option is set to, at
 *   the end of its row. With `items` it opens the menu of those in place of this one. `short` is its name on a key, under its icon.
 * @typedef {MenuItem | null | undefined | false | '' | 0} MaybeItem what is empty (the album of a song that has none) is left out
 * @typedef {Array<MaybeItem | MaybeItem[]>} MenuEntries
 */

/**
 * The rows of a menu in its groups, which have a line between them: a list inside the list is a group of its own, and the rows that stand
 * alone go together. A group that is left with nothing is not there.
 * @param {MenuEntries} entries @returns {MenuItem[][]}
 */
export function menuGroups(entries) {
  /** @type {MenuItem[][]} */
  const groups = [];
  /** @type {MenuItem[] | null} */
  let loose = null;
  for (const entry of entries) {
    if (!entry) continue;
    if (Array.isArray(entry)) {
      const rows = /** @type {MenuItem[]} */ (entry.filter(Boolean));
      if (rows.length) { groups.push(rows); loose = null; }
    } else if (loose) loose.push(entry);
    else groups.push(loose = [entry]);
  }
  return groups;
}

/**
 * How tall a menu is, and what is in it: its rows, the `words` beside the cover at its head and its keys (`tile`), which all grow with the
 * size of the text of the phone. `back` is the row that goes back to the menu it was opened from.
 * @param {{ head?: boolean, quick?: boolean, back?: boolean, groups: number[] }} holds how many rows each group has
 * @param {{ row: number, padding: number, rule: number, side: number, cover: number, words: number, under: number, tile: number }} size of tokens.js
 * @param {number} [fontScale]
 */
export function menuMeasure({ head = false, quick = false, back = false, groups }, size, fontScale = 1) {
  const grown = Math.min(1.7, Math.max(1, fontScale));
  const row = Math.round(size.row * grown);
  const words = head ? Math.round(Math.max(size.cover, size.words * grown)) : 0;
  const tile = quick ? Math.round(size.tile * Math.min(1.35, grown)) : 0;
  const crown = words + (words && tile ? size.under : 0) + tile;
  const blocks = [crown, back ? row : 0, ...groups.map(count => count * row)].filter(Boolean);
  const height = blocks.reduce((sum, block) => sum + block, 0) + size.rule * Math.max(0, blocks.length - 1) + (crown ? size.side : size.padding) + size.padding;
  return { row, words, tile, height };
}
