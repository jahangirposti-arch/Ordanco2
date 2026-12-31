import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lensMap, lightTable } from '../src/components/lensMap.js';

const menu = { width: 256, height: 490, radius: 12, depth: 16, bend: 16 };
/** How far a point of a pane looks from where it is, to the side and down, in points. */
function lookAt(pane, x, y) {
  const { data, columns, rows, scale } = lensMap(pane);
  const at = (Math.min(rows - 1, Math.floor(y / pane.height * rows)) * columns + Math.min(columns - 1, Math.floor(x / pane.width * columns))) * 4;
  return [data[at], data[at + 1]].map(value => (value / 255 - .5) * scale);
}
const near = (value, wanted, by) => assert.ok(Math.abs(value - wanted) <= by, `${value} is not ${wanted}`);

test('a pane of glass is flat in the middle and bends what is behind at its rim, always from further in', () => {
  for (const [x, y] of [[128, 245], [40, 60], [17, 245], [128, 470]]) for (const way of lookAt(menu, x, y)) near(way, 0, .1);
  const [left] = lookAt(menu, 0, 245);
  const [right] = lookAt(menu, 255, 245);
  const [, top] = lookAt(menu, 128, 0);
  const [, foot] = lookAt(menu, 128, 489);
  // The half point that a pixel measures takes a little of it away: at the very edge the curve is at its steepest.
  for (const way of [left, -right, top, -foot]) assert.ok(way > 11 && way <= 16.1, String(way));
  near(left, -right, .2);
  near(top, -foot, .2);
  // Less and less towards the middle.
  const ways = [0, 2, 4, 8, 12].map(x => lookAt(menu, x, 245)[0]);
  for (let at = 1; at < ways.length; at++) assert.ok(ways[at] < ways[at - 1], ways.join(' '));
});

test('nothing outside of the pane is ever asked for, not even at its corners', () => {
  for (const pane of [menu, { width: 448, height: 60, radius: 30, depth: 20, bend: 26 }, { width: 44, height: 44, radius: 22, depth: 14, bend: 18 }]) {
    const { data, columns, rows, scale } = lensMap(pane);
    const mid = [pane.width / 2, pane.height / 2];
    const round = Math.min(pane.radius, ...mid);
    const over = (x, y) => {
      const a = Math.abs(x - mid[0]) - mid[0] + round;
      const b = Math.abs(y - mid[1]) - mid[1] + round;
      return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - round;
    };
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const x = (column + .5) * pane.width / columns;
      const y = (row + .5) * pane.height / rows;
      if (over(x, y) > 0) continue;
      const at = (row * columns + column) * 4;
      const to = [data[at], data[at + 1]].map(value => (value / 255 - .5) * scale);
      assert.ok(over(x + to[0], y + to[1]) <= .3, `${x} ${y} looks outside`);
      assert.equal(data[at + 3], 255);
    }
  }
});

test('the picture of a large pane can be smaller than it, and says the same', () => {
  const whole = lookAt(menu, 3, 245)[0];
  const half = lookAt({ ...menu, ratio: .5 }, 3, 245)[0];
  assert.equal(lensMap({ ...menu, ratio: .5 }).columns, 128);
  near(half, whole, 1.2);
});

test('by night no light gets through the glass past its limit, and by day no shadow does', () => {
  const steps = 40;
  const night = lightTable({ hold: .26, limit: .46, steps });
  const day = lightTable({ hold: .2, limit: .38, day: true, steps });
  let last = -1;
  night.forEach((times, step) => {
    const seen = step / steps * times;
    assert.ok(seen <= .46 && seen >= last - .001, `${step}: ${seen}`);
    if (step / steps <= .26) assert.equal(times, 1);
    last = seen;
  });
  last = -1;
  day.forEach((times, step) => {
    const seen = 1 - (1 - step / steps) * times;
    assert.ok(seen >= .62 && seen >= last - .001, `${step}: ${seen}`);
    if (step / steps >= .8) assert.equal(times, 1);
    last = seen;
  });
});
