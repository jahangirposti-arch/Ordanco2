import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHold, createOpening, scrollFold, scrollReopen, still, unfolded } from '../src/app/scrollFold.js';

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

const opens = offsets => {
  let state = still;
  return offsets.map(offset => (state = scrollReopen(state, offset)).opens);
};

test('the system bar opens once the finger clearly turns back, anywhere in the page, and once for each way up', () => {
  assert.deepEqual(opens([400, 397, 390, 387, 380, 382, 386, 370, 350]), [false, false, false, true, true, true, false, false, true]);
  // A page that was left halfway starts from where it is.
  assert.deepEqual(opens([900, 890, 880]), [false, false, true]);
});

test('a trembling finger does not open the system bar, nor does a list that corrects its height in a throw down', () => {
  assert.ok(!opens([300, 304, 299, 305, 298, 303]).includes(true));
  assert.ok(!opens([1000, 1120, 1050, 1180, 1300]).includes(true));
});

test('a page taken to its top always opens the system bar, slowly or in one throw', () => {
  assert.equal(opens([0, 20, 36, 30, 24, 18]).at(-1), true);
  assert.equal(opens([0, 30, 0]).at(-1), true);
  // Pulling the page past its top, and letting it bounce back, is not a way up or down.
  assert.deepEqual(opens([0, -30, -60, -20, 0]), [false, false, false, false, false]);
});

test('opening the system bar leaves it free to minimize before the next swipe', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hold = createHold();
  const heard = [];
  hold.subscribe(() => heard.push(hold.get()));
  const opening = createOpening(hold);
  opening.request();
  t.mock.timers.tick(100);
  assert.equal(hold.get(), true);
  t.mock.timers.tick(100);
  assert.equal(hold.get(), false);
  // A swipe that starts meanwhile frees it at once, and nothing is left to happen later.
  opening.request();
  opening.release();
  assert.equal(hold.get(), false);
  t.mock.timers.tick(1000);
  assert.deepEqual(heard, [true, false, true, false]);
});

test('what reads a held value hears only of its changes', () => {
  const room = createHold(34);
  const heard = [];
  const leave = room.subscribe(() => heard.push(room.get()));
  for (const value of [34, 83, 83, 60]) room.set(value);
  leave();
  room.set(34);
  assert.deepEqual(heard, [83, 60]);
});

test('at the top of the page the dock is always in full', () => {
  assert.equal(run([200, 400, 10]).folded, false);
  assert.equal(run([0, 12, 24]).folded, false);
  assert.equal(run([-40, 0]).folded, false);
});
