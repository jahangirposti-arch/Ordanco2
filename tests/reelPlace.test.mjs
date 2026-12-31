import assert from 'node:assert/strict';
import test from 'node:test';
import { initialPlaybackQueue, playbackQueueReducer } from '../src/playback/playbackQueue.js';
import { besides, firstReel, reelAfter, songsOnReel } from '../src/playback/reelPlace.js';

const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(id => ({ id }));
const after = (session, ...actions) => actions.reduce(playbackQueueReducer, session);

test('the reel goes one place forward with the next song and one back with the one before, and each song keeps its place', () => {
  let session = after(initialPlaybackQueue, { type: 'play', track: b, tracks: [a, b, c, d] });
  let reel = firstReel(session);
  assert.deepEqual(besides(session), { previous: a, next: c });
  session = after(session, { type: 'next' });
  reel = reelAfter(reel, session);
  assert.deepEqual([reel.line, reel.at], [0, 1]);
  assert.equal(besides(session).previous.id, 'b');
  session = after(session, { type: 'previous' });
  reel = reelAfter(reel, session);
  assert.deepEqual([reel.line, reel.at], [0, 0]);
  assert.equal(besides(session).next.id, 'c', 'the song that was left is still beside it');
  session = after(session, { type: 'previous' });
  reel = reelAfter(reel, session);
  assert.deepEqual([reel.line, reel.at], [0, -1]);
  assert.equal(besides(session).previous, null);
});

test('nothing moves when the song starts again or the queue changes', () => {
  let session = after(initialPlaybackQueue, { type: 'play', track: b, tracks: [a, b, c] });
  const reel = firstReel(session);
  session = after(session, { type: 'restart' }, { type: 'enqueue', track: d });
  assert.equal(reelAfter(reel, session), reel);
  assert.equal(besides(session).next.id, 'd');
});

test('a song from another list starts another line, also when the player was empty', () => {
  const empty = firstReel(initialPlaybackQueue);
  let session = after(initialPlaybackQueue, { type: 'play', track: a, tracks: [a, b] });
  const first = reelAfter(empty, session);
  assert.deepEqual([first.line, first.at], [1, 0]);
  session = after(session, { type: 'play', track: d, tracks: [c, d] });
  const second = reelAfter(first, session);
  assert.deepEqual([second.line, second.at], [2, 0]);
});

test('the next song is only shown when it is known', () => {
  let session = after(initialPlaybackQueue, { type: 'play', track: b, tracks: [a, b] });
  assert.equal(besides(session).next, null);
  session = after(session, { type: 'cycle-repeat' });
  assert.equal(session.repeat, 'all');
  assert.equal(besides(session).next.id, 'a');
  session = after(session, { type: 'toggle-shuffle', seed: .3 });
  assert.equal(besides(session).next, null);
});

test('the songs of the reel come in order, each with the key of its place, and alone without motion', () => {
  let session = after(initialPlaybackQueue, { type: 'play', track: b, tracks: [a, b, c] });
  const reel = firstReel(session);
  const songs = songsOnReel(reel, session);
  assert.deepEqual(songs.map(song => [song.key, song.track.id, song.current]), [['0:-1', 'a', false], ['0:0', 'b', true], ['0:1', 'c', false]]);
  session = after(session, { type: 'next' });
  const next = songsOnReel(reelAfter(reel, session), session);
  assert.deepEqual(next.map(song => [song.key, song.track.id, song.current]), [['0:0', 'b', false], ['0:1', 'c', true]]);
  const alone = songsOnReel(reelAfter(reel, session), session, true);
  assert.deepEqual(alone.map(song => [song.key, song.line, song.track.id]), [['0:1', '0:1', 'c']]);
  assert.deepEqual(songsOnReel(reel, initialPlaybackQueue), []);
});
