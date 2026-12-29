import assert from 'node:assert/strict';
import test from 'node:test';
import { moveSlot, resettle, rowBlock, rowsNear, slotsFor } from '../src/components/dragSlots.js';

const order = slots => Object.keys(slots).sort((a, b) => slots[a] - slots[b]).join('');

test('a dragged row takes its new place and the rows between make room', () => {
  const slots = slotsFor(['a', 'b', 'c', 'd']);
  assert.equal(order(moveSlot(slots, 'a', 2)), 'bcad');
  assert.equal(order(moveSlot(slots, 'd', 1)), 'adbc');
  assert.equal(moveSlot(slots, 'b', 1), slots);
  assert.equal(moveSlot(slots, 'gone', 1), slots);
});

test('a list that changes under the finger keeps the held row where it is', () => {
  const held = moveSlot(slotsFor(['a', 'b', 'c', 'd']), 'b', 3);
  // The queue moved on: its first song started to play.
  assert.equal(order(resettle(['b', 'c', 'd'], held, 'b')), 'cdb');
  // Songs were added at the end.
  assert.equal(order(resettle(['a', 'b', 'c', 'd', 'e'], held, 'b')), 'acdbe');
  // The held song itself left, or nothing is held: the list's own order.
  assert.equal(order(resettle(['a', 'c', 'd'], held, 'b')), 'acd');
  assert.equal(order(resettle(['d', 'c'], held, null)), 'dc');
});

test('a long list draws what is seen of it and a little more at each side', () => {
  const height = 64;
  const seen = (above, view = 800) => rowsNear(above, view, height);
  assert.deepEqual(seen(0), { from: 0, to: 24 });
  for (const above of [0, 1, 500, 5000, 64 * 1000 + 13]) {
    const { from, to } = seen(above);
    const first = Math.floor(above / height);
    const last = Math.ceil((above + 800) / height);
    // One block at least beyond the edges, and never the whole of it.
    assert.ok(from <= Math.max(0, first - rowBlock) && to >= last + rowBlock, `${above}: ${from} to ${to}`);
    assert.ok(to - from <= last - first + rowBlock * 4);
  }
  // It only changes when a whole block has gone by.
  const steps = new Set(Array.from({ length: height * rowBlock }, (_, scrolled) => seen(20 * height * rowBlock + scrolled).from));
  assert.equal(steps.size, 1);
});

test('a list out of sight draws nothing, below the page or gone over the top', () => {
  assert.deepEqual(rowsNear(-5000, 800, 64), { from: 0, to: 0 });
  const past = rowsNear(64 * 200, 800, 64);
  assert.ok(past.from >= 40);
});
