import assert from 'node:assert/strict';
import test from 'node:test';
import { moveSlot, resettle, slotsFor } from '../src/components/dragSlots.js';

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
