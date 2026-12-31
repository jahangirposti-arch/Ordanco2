// The glass of Windows as numbers: how far it bends what is behind, and how much light it lets through. It is the lens of Android
// (modules/folio-glass, Shaders.kt), written down as a picture, because a filter of the window takes its directions from one.

// What a point that bends nothing is: the middle of the scale, of red for the sides and of green for up and down.
const nowhere = 0x80;

/**
 * Where each point of a pane looks, as a picture of `columns` by `rows` (`ratio` of its size): in red how far to the side and in green
 * how far up or down, over `scale` points in all. The pane is flat in the middle and curved at its rim, `depth` wide, where one sees
 * what is further in, up to `bend` away: never what is outside, which the window does not have.
 * @param {{ width: number, height: number, radius: number, depth: number, bend: number, ratio?: number }} pane
 */
export function lensMap({ width, height, radius, depth, bend, ratio = 1 }) {
  const columns = Math.max(1, Math.round(width * ratio));
  const rows = Math.max(1, Math.round(height * ratio));
  const data = new Uint8ClampedArray(columns * rows * 4).fill(nowhere);
  for (let at = 3; at < data.length; at += 4) data[at] = 255;
  const midX = width / 2;
  const midY = height / 2;
  const round = Math.min(radius, midX, midY);
  // Which way is out turns more slowly than the corner itself: a corner as round as the pane would pull from its very middle.
  const soft = Math.min(round * 1.5, midX, midY);
  // Further in than this, on both sides, it is flat, corners included.
  const flat = Math.max(depth, round - (round - depth) * Math.SQRT1_2);
  const put = (column, row, x, y) => {
    const at = (row * columns + column) * 4;
    data[at] = Math.round(255 * (.5 + x));
    data[at + 1] = Math.round(255 * (.5 + y));
  };
  // The four quarters of a pane are the same one, turned round.
  for (let row = 0; row < Math.ceil(rows / 2); row++) {
    const y = midY - (row + .5) * height / rows;
    for (let column = 0; column < Math.ceil(columns / 2); column++) {
      const x = midX - (column + .5) * width / columns;
      if (midX - x >= flat && midY - y >= flat) break;
      const overX = x - midX + round;
      const overY = y - midY + round;
      const inside = round - Math.min(Math.max(overX, overY), 0) - Math.sqrt(Math.max(overX, 0) ** 2 + Math.max(overY, 0) ** 2);
      const curve = Math.min(1, 1 - inside / depth);
      if (curve <= 0) continue;
      const pull = (1 - Math.sqrt(1 - Math.max(curve, 0) ** 2)) / 2;
      const outX = Math.max(x - midX + soft, 0);
      const outY = Math.max(y - midY + soft, 0);
      const length = Math.sqrt(outX * outX + outY * outY);
      const [toX, toY] = length > .001 ? [outX / length * pull, outY / length * pull] : midX - x < midY - y ? [pull, 0] : [0, pull];
      put(column, row, toX, toY);
      put(columns - 1 - column, row, -toX, toY);
      put(column, rows - 1 - row, toX, -toY);
      put(columns - 1 - column, rows - 1 - row, -toX, -toY);
    }
  }
  return { data, columns, rows, scale: bend * 2 };
}

/**
 * By how much the light of each point is multiplied, from black to white in even steps: by night none gets past `limit`, and by day no
 * shadow does (there it is the darkness that is multiplied), so that what is written on the glass is legible over any cover. It starts
 * to be held back at `hold`.
 * @param {{ hold: number, limit: number, day?: boolean, steps?: number }} light
 */
export function lightTable({ hold, limit, day = false, steps = 24 }) {
  const room = Math.max(limit - hold, .001);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const much = day ? 1 - step / steps : step / steps;
    if (much <= hold) return 1;
    return Math.round((hold + room * (1 - Math.exp(-(much - hold) / room))) / much * 1000) / 1000;
  });
}
