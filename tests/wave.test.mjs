import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWave } from '../src/library/wave.js';

const day = 24 * 3600_000;
const now = Date.UTC(2026, 11, 24, 18);
const song = (id, artist = 'Artista ' + id, extra = {}) => ({ id, title: 'Canción ' + id, artist, duration: 200, ...extra });
const heard = (track, extra = {}) => ({ track, seconds: 180, plays: 1, completed: 1, skipped: 0, position: 0, lastPlayedAt: now - 3 * day, lastActivityAt: now - 3 * day, lastEventId: '', ...extra });
/** The same numbers in every run. */
function steady(seed = 1) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return value / 2147483647; };
}
const many = (prefix, count) => Array.from({ length: count }, (_, index) => song(prefix + index));

test('an even wave has two songs of the listener for each new one, and says which are new', () => {
  const wave = buildWave({ saved: many('a', 20), history: [], fresh: many('n', 20), now, random: steady(), limit: 12 });
  assert.equal(wave.length, 12);
  assert.deepEqual(wave.map(track => Boolean(track.recommended)), [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1].map(Boolean));
  assert.ok(wave.every(track => track.wave));
});

test('"lo mío" brings nothing new, and "por descubrir" mostly what is new', () => {
  const from = { saved: many('a', 20), history: [], fresh: many('n', 20), now, limit: 12 };
  assert.equal(buildWave({ ...from, kind: 'known', random: steady() }).filter(track => track.recommended).length, 0);
  assert.equal(buildWave({ ...from, kind: 'new', random: steady() }).filter(track => track.recommended).length, 9);
});

test('when one side runs out the other goes on, and someone new starts with what there is', () => {
  assert.equal(buildWave({ saved: many('a', 3), history: [], fresh: many('n', 9), now, random: steady() }).length, 12);
  assert.equal(buildWave({ saved: many('a', 3), history: [], fresh: many('n', 9), kind: 'known', now, random: steady() }).length, 3);
  assert.equal(buildWave({ saved: [], history: [], fresh: many('n', 9), kind: 'known', now, random: steady() }).length, 9);
  assert.deepEqual(buildWave({ saved: [], history: [], fresh: [], now }), []);
});

test('a singer waits for two others while there are any', () => {
  const songs = ['x', 'y', 'z'].flatMap(name => Array.from({ length: 4 }, (_, index) => song(name + index, name)));
  for (let seed = 1; seed < 30; seed++) {
    const wave = buildWave({ saved: songs, history: [], kind: 'known', now, random: steady(seed) });
    assert.equal(wave.length, 12);
    for (let index = 2; index < 6; index++) assert.equal(new Set(wave.slice(index - 2, index + 1).map(track => track.artist)).size, 3);
  }
});

test('what was just heard comes late, and what was skipped or hidden does not come', () => {
  const tracks = many('a', 10);
  const history = tracks.map((track, index) => heard(track, index === 0 ? { lastPlayedAt: now - 60_000, lastActivityAt: now - 60_000 } : index === 1 ? { lastEventType: 'skip' } : {}));
  let late = 0;
  for (let seed = 1; seed < 40; seed++) {
    const ids = buildWave({ saved: tracks, history, hidden: ['a2'], kind: 'known', now, random: steady(seed) }).map(track => track.id);
    assert.ok(!ids.includes('a1') && !ids.includes('a2'));
    if (ids.indexOf('a0') >= 5) late++;
  }
  assert.ok(late > 34, String(late));
});

test('stations, live and unplayable songs stay out, and no recording comes twice', () => {
  const wave = buildWave({ saved: [song('a'), song('b', 'Radio', { kind: 'station' }), song('c', 'C', { live: true }), song('d', 'D', { isPlayable: false })],
    history: [heard(song('a')), heard(song('e'))], fresh: [song('a'), song('e'), song('f')], now, random: steady() });
  assert.deepEqual(wave.map(track => track.id).sort(), ['a', 'e', 'f']);
});
