/**
 * The wall of the artists a listener hears most: the first one takes two places across and two down, and the rest fill the
 * places beside it, so that no hole is left whatever the width of the page and however many artists there are.
 */

// The narrowest a place can be for a name to be read in it.
const narrowest = 146;

/**
 * The wall of a wide page: how many places it has across, their size, and how many artists fill its two rows.
 * @param {{ width: number, count: number, gap: number, tallest: number }} wall `width` is that of the page, and `tallest` how tall a place can be
 */
export function wallOf({ width, count, gap, tallest }) {
  const fit = Math.max(3, Math.min(7, Math.floor((width + gap) / (narrowest + gap))));
  // Each column past the first two holds two artists: there are no more of them than the artists fill.
  const columns = Math.max(3, Math.min(fit, 2 + Math.floor((count - 1) / 2)));
  const across = (width - gap * (columns - 1)) / columns;
  const down = Math.round(Math.min(tallest, across * 1.2));
  return { columns, across, down, shown: Math.min(count, 1 + 2 * (columns - 2)) };
}

// The narrowest page on which a row of all of them can be read, and how wide each has to be for all to be open.
export const spinesFrom = 680;
const readable = 132;

/**
 * The artists in one row, one open and the others closed, as records on a shelf: how wide the open one and a closed one are, and how tall
 * the row. Where a closed one would be as wide as a tile, they are all open and `alike`.
 * @param {{ width: number, count: number, gap: number }} row `width` is that of the page
 */
export function spinesOf({ width, count, gap }) {
  const room = width - gap * (count - 1);
  const open = Math.round(Math.min(560, Math.max(250, width * .34)));
  const closed = (room - open) / Math.max(1, count - 1);
  const alike = closed >= readable;
  const height = Math.round(Math.min(420, Math.max(300, width * .3)));
  return alike ? { alike, open: room / count, closed: room / count, height } : { alike, open, closed, height };
}

/**
 * The wall of a phone: the first artist at one side, and the next two at the other, one over the other. The others go in a shelf under it.
 * @param {number} width @param {number} gap
 */
export function phoneWall(width, gap) {
  const first = Math.round((width - gap) * .62);
  const height = Math.round(Math.min(340, first * 1.24));
  return { first, height, side: width - gap - first, half: (height - gap) / 2 };
}
