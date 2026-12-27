import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameAlbum } from '../src/library/listenedAlbums.js';
import { trackSnapshot } from '../src/library/listeningLibrary.js';

const album = (id, title, artist) => ({ id, title, artist });

test('an album that was heard is found by its name and its artist, and not by somebody else\'s', () => {
  const results = [album('other', 'Merry Christmas', 'Johnny Mathis'), album('deluxe', 'Merry Christmas (Deluxe Anniversary Edition)', 'Mariah Carey'), album('own', 'Merry Christmas', 'Mariah Carey')];
  assert.equal(sameAlbum(results, { name: 'Merry Christmas', artist: 'Mariah Carey' })?.id, 'own');
  assert.equal(sameAlbum(results.slice(0, 2), { name: 'MERRY CHRISTMAS', artist: 'Mariah Carey' })?.id, 'deluxe');
  assert.equal(sameAlbum(results.slice(0, 1), { name: 'Merry Christmas', artist: 'Mariah Carey' }), null);
  assert.equal(sameAlbum([album('duo', 'Under Pressure', 'Queen y David Bowie')], { name: 'Under Pressure', artist: 'Queen' })?.id, 'duo');
  assert.equal(sameAlbum([album('none', 'Sin nombre', undefined)], { name: 'Sin nombre', artist: 'Alba' })?.id, 'none');
  // Part of a word is not a name: "a-ha" is not in "Tamahara".
  assert.equal(sameAlbum([album('no', 'Hunting High and Low', 'Tamahara')], { name: 'Hunting High and Low', artist: 'ha' }), null);
  // A title that is nothing but its brackets keeps them.
  assert.equal(sameAlbum([album('rest', '(Otros)', 'Alba')], { name: '(Discos)', artist: 'Alba' }), null);
});

test('a song that is kept says which album of the catalog it is of', () => {
  assert.equal(trackSnapshot({ id: 'youtube:abcdefghijk', title: 'Take On Me', artist: 'a-ha', providerId: 'youtube', album: 'Hunting High and Low', albumId: 'MPREb_abcdef' })?.albumId, 'MPREb_abcdef');
  assert.equal(trackSnapshot({ id: 'youtube:abcdefghijk', title: 'Take On Me', artist: 'a-ha', albumId: { not: 'text' } })?.albumId, undefined);
});
