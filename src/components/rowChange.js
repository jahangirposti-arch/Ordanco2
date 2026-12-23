/** @typedef {{ slides: boolean, by: number, added: readonly string[] }} RowChange */

/** Nothing to show as a movement: the list is simply drawn. @type {RowChange} */
export const still = Object.freeze({ slides: false, by: 0, added: Object.freeze([]) });

/**
 * What came into a list or left it since it was last drawn. It is shown as a movement only when it is a few rows (`most`)
 * among others that keep their order: with more, or in another order, it is just another list. Nor is it one above the row
 * that the list holds in its place (`held`, where it was; -1 if none): the rows in sight do not move for it.
 * @template T
 * @param {readonly T[]} before
 * @param {readonly T[]} after
 * @param {(row: T) => string} keyOf
 * @returns {RowChange | null} `by`: how many rows longer the list is now. `added`: the keys of those that came. Null, if
 *   they are the same rows: a movement that is under way goes on.
 */
export function rowChange(before, after, keyOf, { most = 3, held = -1 } = {}) {
  const by = after.length - before.length;
  if (!by && before.every((row, index) => keyOf(row) === keyOf(after[index]))) return null;
  if (!by || Math.abs(by) > most || !before.length || !after.length) return still;
  const [longer, shorter] = by > 0 ? [after, before] : [before, after];
  const extra = [];
  let matched = 0;
  for (const row of longer) {
    const key = keyOf(row);
    if (matched < shorter.length && key === keyOf(shorter[matched])) matched += 1;
    else if ((by > 0 ? matched : matched + extra.length + 1) <= held || extra.push(key) > Math.abs(by)) return still;
  }
  return { slides: true, by, added: by > 0 ? extra : still.added };
}
