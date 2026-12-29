import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { clockParts, createNightWatch, drift, isNight, nextSleep, nightFace } from '../src/playback/nightClock.js';

test('the time as it is said in Spain, and when it is night', () => {
  assert.deepEqual(clockParts(new Date(2026, 11, 29, 9, 5)), { hours: '9', minutes: '05' });
  assert.deepEqual(clockParts(new Date(2026, 11, 29, 0, 0)), { hours: '0', minutes: '00' });
  assert.deepEqual([6, 7, 21, 22, 23].map(isNight), [true, false, false, true, true]);
});

test('the clock and the cover fit in every phone, lying down or upright, and alone the clock is larger', () => {
  for (const [width, height] of [[734, 345], [620, 300], [600, 320], [353, 740], [288, 500], [960, 700]]) {
    const both = nightFace({ width, height, covered: true });
    const alone = nightFace({ width, height, covered: false });
    const across = both.font * 2.06;
    if (both.lying) assert.ok(both.cover + both.gap + across <= width && both.cover <= height && both.font * .75 + 128 <= height);
    else assert.ok(across <= width && both.cover + both.gap + both.font * .75 + 128 <= height);
    assert.ok(alone.font >= both.font && alone.cover === 0, `${width}x${height}`);
  }
  assert.ok(nightFace({ width: 734, height: 345, covered: true }).font >= 200);
});

test('nothing stays on the same points of the screen', () => {
  const places = Array.from({ length: 1440 }, (_, minute) => drift(minute));
  assert.ok(places.every(({ x, y }) => Math.abs(x) <= 7 && Math.abs(y) <= 5));
  assert.ok(places.every((place, minute) => minute === 0 || place.x !== places[minute - 1].x || place.y !== places[minute - 1].y));
});

test('the timer goes round, and one set elsewhere is taken off', () => {
  assert.deepEqual([null, { mode: 'time', minutes: 15 }, { mode: 'time', minutes: 30 }, { mode: 'time', minutes: 60 }, { mode: 'time', minutes: 45 }, { mode: 'track' }].map(nextSleep), [15, 30, 60, null, null, null]);
});

test('it opens after a while lying, charging and untouched, and not again once it is closed by hand', t => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  t.after(() => mock.timers.reset());
  let opened = 0;
  let touched = 0;
  const watch = createNightWatch({ open: () => { opened += 1; }, touchedAt: () => touched });
  watch.set({ placed: true, free: true });
  mock.timers.tick(8000);
  touched = Date.now();
  mock.timers.tick(8000);
  assert.equal(opened, 0);
  mock.timers.tick(4000);
  assert.equal(opened, 1);
  // It is on the screen, and then it is closed.
  watch.set({ placed: true, free: false });
  watch.refuse();
  watch.set({ placed: true, free: true });
  mock.timers.tick(60_000);
  assert.equal(opened, 1);
  // The phone is lifted and put back.
  watch.set({ placed: false, free: true });
  watch.set({ placed: true, free: true });
  mock.timers.tick(12_000);
  assert.equal(opened, 2);
});

test('something else on the screen, or lifting the phone, makes it start again', t => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  t.after(() => mock.timers.reset());
  let opened = 0;
  const watch = createNightWatch({ open: () => { opened += 1; }, touchedAt: () => 0 });
  watch.set({ placed: true, free: true });
  mock.timers.tick(11_000);
  watch.set({ placed: true, free: false });
  mock.timers.tick(11_000);
  watch.set({ placed: true, free: true });
  mock.timers.tick(11_000);
  watch.set({ placed: false, free: true });
  mock.timers.tick(30_000);
  assert.equal(opened, 0);
});
