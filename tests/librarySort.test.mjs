import assert from 'node:assert/strict';
import test from 'node:test';
import { lastAddedFirst, playCounts, sortLibrary } from '../src/library/librarySort.js';

const song = (id, title) => ({ id, title, artist: 'Folio', duration: 200 });
const added = [song('1', 'Árbol'), song('2', 'cielo'), song('3', 'Barco')];
const titles = items => items.map(item => item.title).join(' ');

test('the library shows the last added first, by name, or by how much each song was played', () => {
  const recent = lastAddedFirst(added);
  assert.equal(titles(sortLibrary(recent, 'recent')), 'Barco cielo Árbol');
  assert.equal(titles(sortLibrary(recent, 'alpha')), 'Árbol Barco cielo');
  const playsOf = playCounts([{ track: added[0], plays: 7 }, { track: added[1], plays: 2 }]);
  assert.equal(titles(sortLibrary(recent, 'plays', playsOf)), 'Árbol cielo Barco');
  // Sections without play counts, such as the playlists, keep the recent order.
  assert.equal(titles(sortLibrary(recent, 'plays')), 'Barco cielo Árbol');
  assert.equal(titles(added), 'Árbol cielo Barco', 'the stored order is left alone');
});

test('songs never played keep the recent order, and the same recording counts from any catalog', () => {
  const recent = lastAddedFirst(added);
  assert.equal(titles(sortLibrary(recent, 'plays', playCounts([]))), 'Barco cielo Árbol');
  const elsewhere = { ...song('audius:9', 'cielo'), isrcs: ['ESA011234567'] };
  const playsOf = playCounts([{ track: elsewhere, plays: 4 }]);
  assert.equal(playsOf({ ...added[1], isrcs: ['ESA011234567'] }), 4);
  assert.equal(playsOf(added[2]), 0);
});
