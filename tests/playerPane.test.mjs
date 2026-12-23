import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edgeFade } from '../src/components/edgeFade.js';
import { paneCoverFrame, restingCover } from '../src/playback/playerPane.js';

const large = { x: -49, y: -59, size: 491, radius: 0 };
const small = { x: 20, y: 22, size: 56, radius: 10 };

test('the cover leaves from its own place and lands exactly on the small one', () => {
  assert.deepEqual(paneCoverFrame(0, large, small, 491), { x: -49, y: -59, scale: 1, radius: 0 });
  const end = paneCoverFrame(1, large, small, 491);
  assert.deepEqual([end.x, end.y], [20, 22]);
  assert.ok(Math.abs(end.scale * 491 - 56) < 1e-9);
  // The radius is that of the view before it is scaled: on screen it is the small cover's.
  assert.ok(Math.abs(end.radius * end.scale - 10) < 1e-9);
});

test('on its way the cover only gets smaller, whatever size it is drawn at', () => {
  let before = Infinity;
  for (let open = 0; open <= 1; open += .05) {
    const { scale } = paneCoverFrame(open, large, small, 300);
    assert.ok(scale < before);
    before = scale;
  }
  assert.deepEqual(paneCoverFrame(.5, large, small, 0).scale, 0, 'before it is laid out');
});

test('a framed cover rests in the middle of its room, smaller while the music is paused', () => {
  const area = { x: 0, y: 60, width: 353, height: 400 };
  assert.deepEqual(restingCover(area, 353, 1, 16), { x: 0, y: 83.5, size: 353, radius: 16 });
  const paused = restingCover(area, 300, .8, 20);
  assert.deepEqual(paused, { x: 56.5, y: 140, size: 240, radius: 16 });
});

test('a row dissolves before the controls and as it leaves by the top', () => {
  const seen = y => edgeFade(y, 60, 0, 400, 50, 20);
  assert.equal(seen(100), 1);
  assert.equal(seen(0), 1, 'whole at the top');
  assert.equal(seen(-10), .5);
  assert.equal(seen(-20), 0);
  assert.equal(seen(290), 1, 'its foot is a fade away from the controls');
  assert.equal(seen(315), .5);
  assert.equal(seen(340), 0, 'gone when its foot reaches them');
  assert.equal(edgeFade(500, 60, 0, 400, 0), 1, 'without a fade nothing is hidden');
});
