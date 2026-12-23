import assert from 'node:assert/strict';
import test from 'node:test';
import { bandCount, createAnalyser, windowSize, windowsOf } from '../src/playback/spectrum.js';

const rate = 44_100;
const tone = (hertz, gain = .5, length = windowSize) => Float32Array.from({ length }, (_, i) => gain * Math.sin(2 * Math.PI * hertz * i / rate));
const loudest = levels => levels.indexOf(Math.max(...levels));
const analyse = createAnalyser(rate);

test('silence draws nothing', () => {
  const { levels, bass, wave } = analyse(new Float32Array(windowSize));
  assert.equal(levels.length, bandCount);
  assert.ok(levels.every(level => level === 0));
  assert.equal(bass, 0);
  assert.ok(wave.every(value => value === 0));
});

test('a tone lights its own band, and higher tones light higher bands', () => {
  const bands = [100, 440, 1000, 3000, 9000].map(hertz => loudest(analyse(tone(hertz)).levels));
  for (let i = 1; i < bands.length; i++) assert.ok(bands[i] > bands[i - 1], bands.join(', '));
  const { levels } = analyse(tone(1000));
  assert.ok(levels[0] < .35 && levels.at(-1) < .35, 'bands far from the tone stay low');
});

test('only low sound moves the bass, and louder sound reads higher', () => {
  assert.ok(analyse(tone(60)).bass > .6);
  assert.ok(analyse(tone(4000)).bass < .2);
  const quiet = Math.max(...analyse(tone(440, .02)).levels);
  const loud = Math.max(...analyse(tone(440, .6)).levels);
  assert.ok(quiet > 0 && loud > quiet && loud <= 1);
});

test('the wave follows the sign and height of the samples, and short or broken blocks are safe', () => {
  const { wave } = analyse(tone(40, .8));
  assert.ok(Math.max(...wave) > .7 && Math.min(...wave) < -.7);
  const broken = analyse([NaN, 2, undefined]);
  assert.ok([...broken.levels, broken.bass, ...broken.wave].every(Number.isFinite));
  assert.ok(Math.max(...broken.wave) <= 1);
});

test('a block of samples gives up to two windows that fit in it', () => {
  assert.deepEqual(windowsOf(4096), [0, 2048]);
  assert.deepEqual(windowsOf(1024), [0]);
  assert.deepEqual(windowsOf(470), [0]);
  assert.deepEqual(windowsOf(0), []);
  assert.ok(windowsOf(3000).every(start => start + windowSize <= 3000));
});
