import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardFrame, coverFrame, dismisses, dockPlace, thrownVelocity, underCover } from '../src/playback/playerCard.js';

const screen = { width: 402, height: 874 };
const dock = { x: 21, y: 742, width: 360, height: 48, radius: 30, cover: { x: 29, y: 747, size: 38, radius: 7 } };
const rest = { x: 0, y: 0, grabX: 200, grabY: 300 };
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? ''} ${actual} ≠ ${expected}`);
// The card as it is seen: its rectangle in the window.
const seen = frame => ({ x: frame.left, y: frame.top, width: screen.width * frame.scale, height: (screen.height - frame.lift) * frame.scale });

test('open, the page is the screen itself', () => {
  assert.deepEqual(cardFrame(1, rest, screen, dock), { left: 0, top: 0, scale: 1, lift: 0, radius: 0 });
});

test('closed, the card is exactly the mini player', () => {
  const frame = cardFrame(0, rest, screen, dock);
  const rectangle = seen(frame);
  for (const side of ['x', 'y', 'width', 'height']) near(rectangle[side], dock[side], side);
  near(frame.radius * frame.scale, dock.height / 2, 'a capsule: its radius is never more than half its height');
});

test('the point of the page under the finger stays under it', () => {
  for (const y of [90, 200, 420]) {
    const pull = { x: 46, y, grabX: 120, grabY: 260 };
    const frame = cardFrame(1, pull, screen, dock);
    near(frame.left + pull.grabX * frame.scale, pull.grabX + pull.x, 'x');
    near(frame.top + pull.grabY * frame.scale, pull.grabY + pull.y, 'y');
  }
});

test('dragging up does not lift the page off its place', () => {
  assert.deepEqual(cardFrame(1, { ...rest, x: 30, y: -80 }, screen, dock), cardFrame(1, rest, screen, dock));
});

test('on its way down the card always has rounded corners and never jumps', () => {
  const pull = { x: -20, y: 260, grabX: 200, grabY: 100 };
  let before = cardFrame(1, pull, screen, dock);
  for (let open = .99; open >= 0; open -= .01) {
    const frame = cardFrame(open, pull, screen, dock);
    assert.ok(frame.radius > 8, `radius ${frame.radius} at ${open}`);
    assert.ok(Math.abs(frame.top - before.top) < 12 && Math.abs(frame.radius - before.radius) < 8, `step at ${open}`);
    before = frame;
  }
});

test('with no mini player on screen it goes out below', () => {
  const frame = cardFrame(0, rest, screen, null);
  assert.ok(frame.top > screen.height);
  assert.equal(frame.lift, 0);
  // It is already out when the last hundredths of the movement are left.
  assert.ok(cardFrame(.03, rest, screen, null).top >= screen.height);
});

test('the cover flies between its place in the page and the cover of the mini player', () => {
  const from = { x: -40, y: 0, size: 482, radius: 0 };
  const start = coverFrame(1, from, screen, dock);
  assert.deepEqual([start.x, start.y, start.scale, start.radius], [-40, 0, 1, 0]);
  const end = coverFrame(0, from, screen, dock);
  const card = cardFrame(0, rest, screen, dock);
  near(card.left + end.x * card.scale, dock.cover.x, 'x');
  near(card.top + end.y * card.scale, dock.cover.y, 'y');
  near(end.scale * from.size * card.scale, dock.cover.size, 'size');
  near(end.radius * end.scale * card.scale, dock.cover.radius, 'radius');
});

test('the cover of the page travels right under the one that flies', () => {
  const from = { x: 24, y: 120, size: 354, radius: 16 };
  for (const open of [0, .3, .9, 1]) {
    const at = coverFrame(open, from, screen, dock);
    const moved = underCover(at, from);
    // It is scaled about its centre, and has to end with the same corner and the same size.
    const centre = { x: from.x + from.size / 2 + moved.x, y: from.y + from.size / 2 + moved.y };
    near(centre.x - from.size * moved.scale / 2, at.x, `x at ${open}`);
    near(centre.y - from.size * moved.scale / 2, at.y, `y at ${open}`);
  }
  assert.deepEqual(underCover(coverFrame(1, from, screen, dock), from), { x: 0, y: 0, scale: 1 }, 'at rest it is where the page puts it');
});

test('only a mini player that is really on screen is a place to go back to', () => {
  const frame = { x: 21, y: 742, width: 360, height: 48 };
  const cover = { x: 29, y: 747, width: 38 };
  assert.deepEqual(dockPlace(frame, cover, 874, 7), dock);
  assert.equal(dockPlace({ ...frame, width: 0 }, cover, 874), null, 'not laid out yet');
  assert.equal(dockPlace({ ...frame, y: 0 }, cover, 874), null, 'measured from its own bar, not from the window');
  assert.equal(dockPlace({ ...frame, y: 900 }, cover, 874), null, 'below the screen');
  // A cover measured somewhere else lands where covers are, at the start of the bar.
  assert.deepEqual(dockPlace(frame, { x: 0, y: 0, width: 38 }, 874).cover, { x: 27, y: 748, size: 36, radius: 8 });
});

test('letting go closes the player by distance or by speed, and never against the finger', () => {
  assert.equal(dismisses(260, 0, 874), true);
  assert.equal(dismisses(120, 0, 874), false);
  assert.equal(dismisses(30, 900, 874), true, 'a flick is enough');
  assert.equal(dismisses(400, -600, 874), false, 'thrown back up');
  assert.equal(dismisses(-10, 2000, 874), false);
});

test('the card leaves at the speed it was thrown, within reason', () => {
  near(thrownVelocity(1000, 242, dock, screen), -2);
  assert.equal(thrownVelocity(90_000, 0, dock, screen), -12);
  near(thrownVelocity(-300, 100, dock, screen), 0);
  assert.ok(thrownVelocity(500, 860, null, screen) > -4, 'close to its end it does not divide by nothing');
});
