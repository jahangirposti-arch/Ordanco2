import assert from 'node:assert/strict';
import test from 'node:test';
import { aimSide, coverAim, rowsOfInterest } from '../src/components/coverAim.js';

/** A picture whose colour at each point `colour(x, y)` says, both from 0 to 1. */
function picture(colour) {
  const pixels = new Uint8ClampedArray(aimSide * aimSide * 4);
  for (let y = 0; y < aimSide; y++) for (let x = 0; x < aimSide; x++) pixels.set([...colour(x / aimSide, y / aimSide), 255], (y * aimSide + x) * 4);
  return pixels;
}
const face = [190, 135, 105];
const within = (x, y, middle, tall) => Math.hypot((x - .5) / .16, (y - middle) / tall) < 1;
const strip = 816 / 1536;
/** Where a height of the picture is seen in the window, from 0 (its top) to 1. */
const seenAt = (height, aim) => (height - (1 - strip) * aim) / strip;

test('a face is seen over the controls wherever it is in the cover', () => {
  for (const middle of [.25, .4, .55, .7]) {
    const aim = coverAim(rowsOfInterest(picture((x, y) => (within(x, y, middle, .13) ? face : [20, 60, 120]))), strip);
    const at = seenAt(middle, aim);
    assert.ok(at > .12 && at < .52, `a face at ${middle} is at ${at.toFixed(2)} of the window, with ${aim}`);
  }
});

test('an even cover is seen a little over its middle, and one that fits whole by its middle', () => {
  const plain = rowsOfInterest(picture(() => [90, 90, 90]));
  assert.ok(coverAim(plain, strip) > .15 && coverAim(plain, strip) < .5);
  assert.equal(coverAim(plain, 1), .5);
  assert.equal(coverAim(plain, 1.4), .5);
  assert.equal(coverAim(null, strip), .5);
});

test('resizing the window a little does not move the cover all the time', () => {
  const rows = rowsOfInterest(picture((x, y) => (within(x, y, .4, .13) ? face : [20, 60, 120])));
  const aims = Array.from({ length: 21 }, (_, step) => coverAim(rows, .5 + step * .002));
  assert.ok(new Set(aims).size <= 2, String(aims));
});
