import assert from 'node:assert/strict';
import test from 'node:test';
import { genreShelfTitles, homePlaylists, recentlyAdded } from '../src/library/homeShelves.js';

const list = (id, ...ids) => ({ id, title: id, ids });
const song = id => ({ id, title: 'Canción ' + id });

test('Home shows the playlists with songs, pinned first and then the last created', () => {
  const lists = [list('a', '1'), list('b', '1'), list('vacía'), list('c', '1')];
  assert.deepEqual(homePlaylists(lists).map(item => item.id), ['c', 'b', 'a']);
  assert.deepEqual(homePlaylists(lists, ['a', 'vacía']).map(item => item.id), ['a', 'c', 'b']);
  // Biblioteca puts the last pinned first; pinned albums and artists share the same list of ids.
  assert.deepEqual(homePlaylists(lists, ['b', 'MPREb_album', 'c']).map(item => item.id), ['b', 'c', 'a']);
  assert.equal(homePlaylists(lists, [], 2).length, 2);
  assert.deepEqual(homePlaylists([]), []);
});

test('the songs added lately leave out what is already above, and need three to be a shelf', () => {
  const saved = ['1', '2', '3', '4', '5'].map(song);
  assert.deepEqual(recentlyAdded(saved, ['5']).map(track => track.id), ['4', '3', '2', '1']);
  assert.deepEqual(recentlyAdded(saved, ['5', '4', undefined, '3']), []);
  assert.equal(recentlyAdded(saved, [], 3).length, 3);
  // A saved song whose details are not known yet has nothing to show.
  assert.deepEqual(recentlyAdded([song('1'), song('2'), { id: '3' }]), []);
});

test('two genres with a shelf of the same name do not repeat its title', () => {
  const groups = [{ genre: 'Indie', shelves: [{ title: 'Selección' }, { title: 'Álbumes para ti' }] },
    { genre: 'Pop', shelves: [{ title: 'Selección' }, { title: 'Álbumes para ti' }] }];
  const shelves = genreShelfTitles(groups);
  assert.deepEqual(shelves.map(item => item.title), ['Más indie para ti', 'Álbumes para ti', 'Más pop para ti', 'Álbumes para ti: pop']);
  assert.equal(new Set(shelves.map(item => item.key)).size, 4);
  assert.equal(shelves[3].shelf, groups[1].shelves[1]);
});
