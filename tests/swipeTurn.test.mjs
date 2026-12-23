import assert from 'node:assert/strict';
import test from 'node:test';
import { swipeTurn } from '../src/playback/swipeTurn.js';

const turn = (translation, velocity = 0) => swipeTurn(translation, velocity, 80, 700);

test('a swipe changes the song by distance or by a flick in its own direction', () => {
  assert.equal(turn(-120), 1);
  assert.equal(turn(120), -1);
  assert.equal(turn(-30, -900), 1);
  assert.equal(turn(30, 900), -1);
  assert.equal(turn(-60), 0);
  assert.equal(turn(0, -900), 0);
});

test('a flick back against the drag keeps the song, however far it had gone', () => {
  assert.equal(turn(-120, 900), 0);
  assert.equal(turn(120, -900), 0);
  assert.equal(turn(-30, 900), 0);
  assert.equal(turn(-120, 200), 1, 'a slow change of mind is not a flick');
});
