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

/** The places for a list that changed while the row `held` was in the air: that row stays where the finger has it. */
export function resettle(ids, slots, held) {
  'worklet';
  const next = slotsFor(ids);
  if (held === null || next[held] === undefined || slots[held] === undefined) return next;
  return moveSlot(next, held, Math.min(slots[held], ids.length - 1));
}
