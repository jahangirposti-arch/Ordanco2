import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverLight, coverPose, coverSeed, coverTilt } from '../src/playback/coverMotion.js';

const frames = [[402, 482], [320, 320], [744, 620]];
const moments = Array.from({ length: 400 }, (_, index) => index / 200);

test('no edge of the cover is ever seen, at any moment, for any song, waking up or at rest', () => {
  for (const [width, height] of frames) for (const seed of [0, .13, .5, .77, .999]) for (const life of [0, .05, .4, 1]) for (const sideways of [false, true]) {
    for (const clock of moments) {
      const pose = coverPose(clock, seed, life, width, height, sideways);
      const angle = -pose.rotate * Math.PI / 180;
      for (const [cornerX, cornerY] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        // Each corner of the frame, as a point of the picture before it was moved, turned and enlarged.
        const x = cornerX * width / 2 - pose.x;
        const y = cornerY * height / 2 - pose.y;
        const within = [(x * Math.cos(angle) - y * Math.sin(angle)) / pose.zoom, (x * Math.sin(angle) + y * Math.cos(angle)) / pose.zoom];
        assert.ok(Math.abs(within[0]) <= width / 2 + 1e-6 && Math.abs(within[1]) <= height / 2 + 1e-6,
          `${width}×${height} seed ${seed} life ${life} clock ${clock}`);
      }
    }
  }
});

test('at rest the cover is exactly as it was drawn', () => {
  const { x, y, rotate, zoom } = coverPose(3.7, .4, 0, 402, 482);
  assert.deepEqual([Math.abs(x), Math.abs(y), Math.abs(rotate), zoom], [0, 0, 0, 1]);
  const tilt = coverTilt(3.7, .4, 0);
  assert.deepEqual([Math.abs(tilt.x), Math.abs(tilt.y)], [0, 0]);
});

test('the camera moves slowly, without a jump where one lap meets the next', () => {
  let before = coverPose(0, .3, 1, 402, 482);
  for (let clock = 1 / 1560; clock < 2.2; clock += 1 / 1560) { // A frame at 60 per second, over a lap of 26 s.
    const pose = coverPose(clock, .3, 1, 402, 482);
    assert.ok(Math.hypot(pose.x - before.x, pose.y - before.y) < .5, `at ${clock}`);
    before = pose;
  }
});

test('a still from a video only moves sideways, so its bands stay out', () => {
  for (const clock of moments) {
    const pose = coverPose(clock, .3, 1, 402, 482, true);
    assert.equal(pose.rotate, 0);
    assert.equal(pose.y, 0);
  }
});

test('each song has a path of its own, always the same', () => {
  assert.equal(coverSeed('youtube:a1'), coverSeed('youtube:a1'));
  const seeds = ['youtube:a1', 'youtube:a2', 'audius:a1', '', undefined].map(coverSeed);
  assert.ok(seeds.every(seed => seed >= 0 && seed < 1));
  assert.notEqual(seeds[0], seeds[1]);
  assert.notDeepEqual(coverPose(.2, seeds[0], 1, 402, 482), coverPose(.2, seeds[1], 1, 402, 482));
});

test('the light crosses from side to side twice in a lap and is gone in between', () => {
  const passes = moments.filter(clock => clock < 1).map(coverLight);
  assert.equal(passes.filter((value, index) => value >= 0 && (passes[index - 1] ?? -1) < 0).length, 2);
  assert.ok(passes.filter(value => value < 0).length > passes.length * .7);
  assert.ok(passes.every(value => value === -1 || (value >= 0 && value <= 1)));
});
