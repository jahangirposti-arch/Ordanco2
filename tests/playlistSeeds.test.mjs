import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPlaylistSeed, seedSources, songCount } from '../src/library/playlistSeed.js';

const song = (id, title = id, artist = 'X') => ({ id, title, artist });

test('a new playlist combines the chosen sources in the order they were chosen, each song once', () => {
  const pools = { favorites: [song('a'), song('b')], recent: [song('b'), song('c'), null, { title: 'no id' }], queue: [song('q')] };
  assert.deepEqual(buildPlaylistSeed(pools, { sources: ['recent', 'favorites'] }).map(track => track.id), ['b', 'c', 'a']);
  assert.deepEqual(buildPlaylistSeed(pools, { sources: [] }), []);
  assert.deepEqual(buildPlaylistSeed(pools, { sources: ['missing'] }), []);
  assert.ok(seedSources.every(source => source.id && source.title && source.icon));
});

test('the size cuts the chosen songs before they are put in order', () => {
  const pools = { recent: Array.from({ length: 60 }, (_, index) => song('r' + index, 'T' + (60 - index))) };
  const first = buildPlaylistSeed(pools, { sources: ['recent'], limit: '25' });
  assert.equal(first.length, 25);
  assert.equal(first[0].id, 'r0');
  assert.equal(buildPlaylistSeed(pools, { sources: ['recent'], limit: 'all' }).length, 60);
  const byTitle = buildPlaylistSeed(pools, { sources: ['recent'], limit: '25', order: 'title' });
  assert.deepEqual(new Set(byTitle.map(track => track.id)), new Set(first.map(track => track.id)));
  assert.deepEqual(byTitle.slice(0, 3).map(track => track.title), ['T36', 'T37', 'T38']);
});

test('songs can be ordered by artist then title, or shuffled', () => {
  const pools = { favorites: [song('1', 'Beta', 'Zoe'), song('2', 'Alfa', 'Ana'), song('3', 'Ámbar', 'Zoe')] };
  assert.deepEqual(buildPlaylistSeed(pools, { sources: ['favorites'], order: 'artist' }).map(track => track.id), ['2', '3', '1']);
  const shuffled = buildPlaylistSeed(pools, { sources: ['favorites'], order: 'shuffle', random: () => 0 });
  assert.deepEqual(shuffled.map(track => track.id), ['2', '3', '1']);
  assert.deepEqual(pools.favorites.map(track => track.id), ['1', '2', '3']);
  assert.equal(songCount(1), '1 canción');
  assert.equal(songCount(4), '4 canciones');
});
