import assert from 'node:assert/strict';
import test from 'node:test';
import { coverPlace, liftCover, takeLift } from '../src/components/coverLift.js';
import { cardFrame } from '../src/playback/playerCard.js';

const screen = { width: 393, height: 852 };
const still = { x: 0, y: 0, grabX: 0, grabY: 0 };
const tileAt = (...frame) => ({ measureInWindow: done => done(...frame) });

test('a page grows out of the cover that was tapped: its top is the cover, and it ends filling the screen', () => {
  const place = coverPlace(20, 300, 160, 160, 12, screen);
  const closed = cardFrame(0, still, screen, place);
  assert.equal(closed.left, 20);
  assert.equal(closed.top, 300);
  // The picture of the page is as wide as the screen and square: at this scale it is the tile, and the rest is clipped.
  assert.ok(Math.abs(closed.scale * screen.width - 160) < 1e-9);
  assert.ok(Math.abs((screen.height - closed.lift) * closed.scale - 160) < 1e-9);
  assert.ok(Math.abs(closed.radius * closed.scale - 12) < 1e-9);
  assert.deepEqual(cardFrame(1, still, screen, place), { left: 0, top: 0, scale: 1, lift: 0, radius: 0 });
});

test('only a square cover that can be seen is one to grow out of', () => {
  assert.equal(coverPlace(20, 300, 160, 90, 12, screen), null, 'a wide picture');
  assert.equal(coverPlace(20, 810, 160, 160, 12, screen), null, 'mostly under the foot of the screen');
  assert.equal(coverPlace(-120, 300, 160, 160, 12, screen), null, 'mostly out of its shelf');
  assert.equal(coverPlace(0, 0, 0, 0, 12, screen), null, 'not laid out');
  assert.equal(coverPlace(undefined, 0, 160, 160, 12, screen), null);
});

test('the page of a genre grows out of its tile, which is wider than tall, and goes back into it', () => {
  const place = coverPlace(20, 300, 172, 80, 18, screen, false);
  const closed = cardFrame(0, still, screen, place);
  // As wide as the tile, and clipped to its height: not to a square.
  assert.ok(Math.abs(closed.scale * screen.width - 172) < 1e-9);
  assert.ok(Math.abs((screen.height - closed.lift) * closed.scale - 80) < 1e-9);
  assert.deepEqual(cardFrame(1, still, screen, place), { left: 0, top: 0, scale: 1, lift: 0, radius: 0 });
  let lift;
  liftCover(tileAt(20, 300, 172, 80), 'drawing', 18, screen, () => { lift = takeLift(); }, false);
  assert.deepEqual([lift.square, lift.place.height], [false, 80]);
  assert.equal(coverPlace(20, 830, 172, 80, 18, screen, false), null, 'mostly under the foot of the screen');
});

test('the cover is given once, to the page that opens right after the tap', () => {
  let opened = 0;
  liftCover(tileAt(20, 300, 160, 160), 'cover', 12, screen, () => { opened++; });
  assert.equal(opened, 1);
  assert.equal(takeLift().cover, 'cover');
  assert.equal(takeLift(), undefined);
  // A tile that cannot be measured opens its page all the same, with nothing to grow out of.
  liftCover(null, 'cover', 12, screen, () => { opened++; });
  assert.equal(opened, 2);
  assert.equal(takeLift(), undefined);
});
