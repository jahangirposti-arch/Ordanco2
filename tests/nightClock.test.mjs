import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { clockParts, createNightWatch, drift, figure, isNight, nextSleep, standFace } from '../src/playback/nightClock.js';

test('the time as it is said in Spain, and when it is night', () => {
  assert.deepEqual(clockParts(new Date(2026, 11, 29, 9, 5)), { hours: '9', minutes: '05' });
  assert.deepEqual(clockParts(new Date(2026, 11, 29, 0, 0)), { hours: '0', minutes: '00' });
  assert.deepEqual([6, 7, 21, 22, 23].map(isNight), [true, false, false, true, true]);
});

// The room of phones and tablets, without what the system keeps for itself: small and large, upright and lying down.
const rooms = [[353, 759], [381, 860], [343, 631], [328, 584], [288, 448], [734, 356], [860, 370], [635, 343], [608, 312], [448, 288], [720, 960], [960, 720], [984, 1310], [1310, 984]];
const clockFrame = ({ x, y, font }) => ({ x: x - font * 1.03, y: y - font * figure / 2, width: font * 2.06, height: font * figure });
const inside = (frame, width, height) => frame.x >= -.5 && frame.y >= -.5 && frame.x + frame.width <= width + .5 && frame.y + frame.height <= height + .5;
const apart = (a, b) => a.x + a.width <= b.x + .5 || b.x + b.width <= a.x + .5 || a.y + a.height <= b.y + .5 || b.y + b.height <= a.y + .5;

test('the clock, the cover, the song and the keys fit in every phone without touching, also with large text', () => {
  for (const [width, height] of rooms) for (const scale of [.85, 1, 1.25]) {
    const face = standFace({ width, height, scale });
    const name = `${width}x${height} at ${scale}`;
    const parts = { day: face.day, clock: clockFrame(face.clock), cover: face.cover, words: face.words, keys: face.keys };
    for (const [part, frame] of Object.entries(parts)) {
      assert.ok(inside(frame, width, height), `${part} is out of ${name}`);
      for (const [other, where] of Object.entries(parts)) assert.ok(part === other || apart(frame, where), `${part} over ${other} in ${name}`);
    }
    // What comes in the place of the cover leaves the clock, the song and the keys as they are.
    for (const kept of ['clock', 'words', 'keys']) assert.ok(apart(face.panel, parts[kept]), `the buttons over the ${kept} in ${name}`);
    assert.ok(inside(face.panel, width, height), name);
  }
});

test('its buttons are large: the three of the foot for a thumb that does not look, and the others as those of any car', () => {
  for (const [width, height] of rooms) {
    const { lying, panel, keys, cover } = standFace({ width, height });
    const [columns, rows] = lying ? [3, 3] : [4, 2];
    assert.ok(keys.height >= 72 && (keys.width - 20) / 3.5 >= 70, `${width}x${height}`);
    assert.ok((panel.width - (columns - 1) * 8) / columns >= 48 && (panel.height - (rows - 1) * 8) / rows >= 48, `${width}x${height}: ${panel.width}x${panel.height}`);
    assert.ok(cover.width >= 150, `${width}x${height}: ${cover.width}`);
  }
});

test('the clock is read from the other side of the room, and alone or without a song it is larger', () => {
  for (const [width, height] of rooms) {
    const face = standFace({ width, height });
    const empty = standFace({ width, height, empty: true });
    assert.ok(face.lone.font >= face.clock.font && empty.clock.font >= face.clock.font && face.lone.font >= empty.clock.font, `${width}x${height}`);
    for (const place of [face.lone, empty.clock]) assert.ok(inside(clockFrame(place), width, height), `${width}x${height}`);
    assert.ok(face.lone.day >= 0 && apart(clockFrame(empty.clock), empty.keys) && apart(clockFrame(empty.clock), empty.top), `${width}x${height}`);
  }
  assert.ok(standFace({ width: 734, height: 356 }).clock.font >= 180 && standFace({ width: 353, height: 759 }).clock.font >= 165);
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
