/** The place of each row of a list being put in order: `{ [id]: index }`. Both run on the UI thread while a finger drags. */
export function slotsFor(ids) {
  'worklet';
  const slots = {};
  for (let index = 0; index < ids.length; index++) slots[ids[index]] = index;
  return slots;
}

/** Takes one row to another place; the rows between the two make room. */
export function moveSlot(slots, id, to) {
  'worklet';
  const from = slots[id];
  if (from === undefined || from === to) return slots;
  const next = {};
  for (const key of Object.keys(slots)) {
    const slot = slots[key];
    if (key === id) next[key] = to;
    else if (from < to && slot > from && slot <= to) next[key] = slot - 1;
    else if (from > to && slot >= to && slot < from) next[key] = slot + 1;
    else next[key] = slot;
  }
  return next;
}

/** Rows are drawn by blocks: working out which ones, for every row that goes by, would cost more than it saves. */
export const rowBlock = 8;

/**
 * The rows of a long list to draw, `from` one and up to the one before `to`: what is seen of it, and one to two blocks more at
 * each side, for a scroll to find them there. `above` is how much of the list has already gone out over the top.
 */
export function rowsNear(above, height, rowHeight) {
  'worklet';
  const from = Math.floor(above / rowHeight / rowBlock) - 1;
  const to = Math.ceil((above + height) / rowHeight / rowBlock) + 1;
  return { from: Math.max(0, from) * rowBlock, to: Math.max(0, to) * rowBlock };
}

/** The places for a list that changed while the row `held` was in the air: that row stays where the finger has it. */
export function resettle(ids, slots, held) {
  'worklet';
  const next = slotsFor(ids);
  if (held === null || next[held] === undefined || slots[held] === undefined) return next;
  return moveSlot(next, held, Math.min(slots[held], ids.length - 1));
}
