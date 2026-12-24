import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { steadyHandlers } from '../src/app/useHandlers.js';
import { playsFrom } from '../src/playback/nowPlaying.js';
import { recordingIndex } from '../src/playback/recordingIdentity.js';
import * as shownPlayer from '../src/playback/shownPlayer.js';

const { followsClock, samePlayer } = shownPlayer;

const { transformFileSync } = createRequire(import.meta.url)('@babel/core');
function load(file, modules) {
  const { code } = transformFileSync(fileURLToPath(new URL(file, import.meta.url)), { configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
  const exports = {};
  runInNewContext(code, { exports, require: id => modules[id] ?? {} });
  return exports;
}

test('a handler is always the same function and does what the last one given does', () => {
  const said = [];
  const { keep, steady } = steadyHandlers({ open: value => { said.push('first ' + value); return 1; }, close: () => 'closed' });
  const { open, close } = steady;
  assert.equal(open('a'), 1);
  keep({ open: value => { said.push('second ' + value); return 2; }, close: () => 'closed again' });
  assert.equal(steady.open, open);
  assert.equal(open('b'), 2);
  assert.equal(close(), 'closed again');
  assert.deepEqual(said, ['first a', 'second b']);
});

const state = (status = {}, rest = {}) => ({ track: song, videoMode: false, progress: 0, ...rest,
  status: { playing: true, isBuffering: false, isLoaded: true, duration: 200, currentTime: 0, ...status } });
const song = { id: 'youtube:one' };

test('the time that runs does not draw the app again while the clock tells it', () => {
  const shown = state();
  assert.equal(samePlayer(shown, state({ currentTime: 2 }, { progress: 1 })), true);
  assert.equal(samePlayer(shown, state({ playing: false })), false);
  assert.equal(samePlayer(shown, state({ isBuffering: true })), false);
  assert.equal(samePlayer(shown, state({ duration: 201 })), false);
  assert.equal(samePlayer(shown, state({}, { track: { id: 'youtube:two' } })), false);
});

test('without the clock, as in the visible video, the time is part of what is seen', () => {
  assert.equal(followsClock(state()), true);
  assert.equal(followsClock(state({}, { videoMode: true })), false);
  assert.equal(followsClock(state({ isLoaded: false })), false);
  assert.equal(samePlayer(state({}, { videoMode: true }), state({ currentTime: 2 }, { videoMode: true })), false);
  assert.equal(samePlayer(state({ isLoaded: false }), state({ isLoaded: false, currentTime: 30 })), false);
});

test('what is pressed knows the second of the song from the clock, and from the status when there is none', () => {
  const { playbackSeconds } = load('../src/playback/usePlaybackTime.js', { './shownPlayer.js': shownPlayer });
  const clock = { subscribe: () => () => {}, get: () => ({ currentTime: 42.5 }) };
  assert.equal(playbackSeconds({ ...state({ currentTime: 40 }), clock }), 42.5);
  assert.equal(playbackSeconds({ ...state({ currentTime: 12 }, { videoMode: true }), clock }), 12);
  assert.equal(playbackSeconds(state({ currentTime: 7 })), 7);
});

test('a playlist does not claim what comes from "Tu onda", even when they share the song', () => {
  const songs = [{ id: 'youtube:one', title: 'Uno', artist: 'Ana' }, { id: 'youtube:two', title: 'Dos', artist: 'Ana' }];
  const playing = order => ({ track: order[0], order, playing: true, toggle() {} });
  assert.equal(playsFrom(playing(songs), recordingIndex(songs)), true);
  assert.equal(playsFrom(playing(songs.map(track => ({ ...track, wave: true }))), recordingIndex(songs)), false);
});
