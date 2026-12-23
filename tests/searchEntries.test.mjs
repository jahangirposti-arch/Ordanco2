import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupTracks, matchTrackGroups, mergeSearchSources, closestKnownTerm } from '../src/catalog/searchEntries.js';

test('search groups tagged files by artist and album without merging unrelated releases', () => {
  const tracks = [
    { id: '1', title: 'Primera', artist: 'Lúcia', album: 'Vértigo' },
    { id: '2', title: 'Segunda', artist: 'Lucia', album: 'Vertigo' },
    { id: '3', title: 'Otra', artist: 'Marina', album: 'Vértigo' },
    { id: '4', title: 'Sin etiquetas', artist: 'Tu música' },
  ];
  const albums = groupTracks(tracks, 'albums', 'local');
  assert.equal(albums.length, 2);
  assert.deepEqual(matchTrackGroups(albums, 'vertigo lucia')[0].tracks.map(track => track.id), ['1', '2']);
  assert.deepEqual(groupTracks(tracks, 'artists', 'local').map(group => group.name), ['Lúcia', 'Marina']);
});

test('one search lists YouTube Music first and the other catalogs only add what it did not have', () => {
  const youtube = { id: 'youtube:a', title: 'One More Time', artist: 'Daft Punk', duration: 320 };
  const live = { id: 'youtube:b', title: 'One More Time', artist: 'Daft Punk', duration: 280 };
  const copy = { id: 'audius:1', title: 'One more time', artist: 'Daft Punk', duration: 301 };
  const exact = { id: 'audius:2', title: 'one more time (mix)', artist: 'Someone', duration: 200 };
  const gone = { id: 'audius:3', title: 'Around the World', artist: 'Daft Punk', isPlayable: false };
  const file = { id: 'local', title: 'One More', artist: 'Tu música' };
  const other = { id: 'musicbrainz:recording:1', title: 'One More Time', artist: 'Joe Jackson', duration: 200 };
  const entries = mergeSearchSources('songs', [[[youtube, live]], [[file]], [[exact, copy, gone]], [[other, { ...copy, id: 'musicbrainz:recording:2' }]]]);
  assert.deepEqual(entries.map(entry => entry.id), ['youtube:a', 'youtube:b', 'local', 'audius:2', 'musicbrainz:recording:1']);
});

test('later pages of any catalog go below what is already on screen', () => {
  const item = id => ({ id, name: id });
  const first = mergeSearchSources('artists', [[[item('a')]], [[item('b')]]]).map(entry => entry.id);
  const second = mergeSearchSources('artists', [[[item('a')], [item('c')]], [[item('b')], [item('d'), item('c')]]]).map(entry => entry.id);
  assert.deepEqual(first, ['a', 'b']);
  assert.deepEqual(second, ['a', 'b', 'c', 'd']);
  // Without YouTube Music the rest still answer.
  assert.deepEqual(mergeSearchSources('artists', [[], [[item('b')]]]).map(entry => entry.id), ['b']);
});

test('a spelling suggestion comes only from names the listener already knows', () => {
  const known = ['Kevin MacLeod', 'Kimiko Ishizaka', 'Chopin', 'jazz'];
  assert.equal(closestKnownTerm('kevn macleod', known), 'Kevin MacLeod');
  assert.equal(closestKnownTerm('Chopn', known), 'Chopin');
  assert.equal(closestKnownTerm('Chopin', known), null);
  assert.equal(closestKnownTerm('jaz', known), null);
  assert.equal(closestKnownTerm('Beethoven', known), null);
});
