import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dockShape, dockSizes } from '../src/app/dockShape.js';
import { scrollFold, unfolded } from '../src/app/scrollFold.js';

const run = (offsets, state = unfolded) => offsets.reduce(scrollFold, state);

test('the dock folds scrolling down and comes back scrolling up, without waiting for the top', () => {
  const down = run([20, 60, 120, 400]);
  assert.equal(down.folded, true);
  assert.equal(run([396], down).folded, true);
  assert.equal(run([396, 380], down).folded, false);
});

test('a small tremble of the finger changes nothing, in either state', () => {
  const still = run([30, 34, 30, 35, 31, 36]);
  assert.equal(still.folded, run([30]).folded);
  const folded = run([100, 300]);
  assert.equal(run([294, 300, 295, 301], folded).folded, true);
});

test('at the top of the page the dock is always in full', () => {
  assert.equal(run([200, 400, 10]).folded, false);
  assert.equal(run([0, 12, 24]).folded, false);
  assert.equal(run([-40, 0]).folded, false);
});

const width = 351;
const row = 58;
const { folded: small, gap, player } = dockSizes;

test('the dock is one row and the mini player over it; folded, the three are side by side and smaller', () => {
  const full = dockShape(width, row, 0, 0);
  assert.deepEqual(full.start, { width: width - row - gap, height: row });
  assert.deepEqual(full.end, { width: row, height: row });
  assert.deepEqual(full.player, { left: 0, width, height: player, bottom: row + gap });
  const folded = dockShape(width, row, 1, 0);
  assert.deepEqual([folded.start, folded.end], [{ width: small, height: small }, { width: small, height: small }]);
  assert.deepEqual(folded.player, { left: small + gap, width: width - (small + gap) * 2, height: small, bottom: 0 });
});

test('in Buscar the pill and the circle change places, the mini player stays as it is, and folded nothing is different', () => {
  const tabs = dockShape(width, row, 0, 0);
  const search = dockShape(width, row, 0, 1);
  assert.deepEqual([search.start, search.end], [tabs.end, tabs.start]);
  assert.deepEqual(search.player, tabs.player);
  assert.deepEqual(dockShape(width, row, 1, 1), dockShape(width, row, 1, 0));
});

test('on its way the dock never grows, its ends never cross, and the mini player lands between them', () => {
  let before = dockShape(width, row, 0, 0);
  for (let at = 1; at <= 40; at++) {
    for (const searching of [0, .5, 1]) {
      const { start, end } = dockShape(width, row, at / 40, searching);
      assert.ok(start.width + end.width + gap <= width + 1e-9);
      assert.equal(start.height, end.height);
    }
    const shape = dockShape(width, row, at / 40, 0);
    assert.ok(shape.start.width <= before.start.width && shape.player.height <= before.player.height && shape.player.bottom <= before.player.bottom);
    // Once it is in their row, there is room for it.
    if (shape.player.bottom < 1) assert.ok(shape.player.left >= shape.start.width + gap - 1e-9);
    before = shape;
  }
});
