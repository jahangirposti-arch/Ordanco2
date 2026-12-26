import assert from 'node:assert/strict';
import test from 'node:test';
import { genreShelfTitles, homePlaylists, oncePerSong, recentlyAdded } from '../src/library/homeShelves.js';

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

test('a song is there once, whichever of its recordings was heard', () => {
  const heard = [{ id: '1', title: 'Never Gonna Give You Up', artist: 'Rick Astley' }, { id: '2', title: 'Take On Me', artist: 'a-ha' },
    { id: '3', title: 'Never Gonna Give You Up (Official Video)', artist: 'Rick Astley' }, { id: '4', title: 'Take On Me', artist: 'Weezer' }];
  assert.deepEqual(oncePerSong(heard).map(track => track.id), ['1', '2', '4']);
  assert.deepEqual(oncePerSong(heard, { title: 'Take on me (2016 remaster)', artist: 'A-ha' }).map(track => track.id), ['1', '4']);
  // Of a song without an artist nobody can say that it is the same one.
  assert.equal(oncePerSong([song('1'), song('1')]).length, 2);
});

test('two genres with a shelf of the same name do not repeat its title', () => {
  const groups = [{ genre: 'Indie', shelves: [{ title: 'Selección' }, { title: 'Álbumes para ti' }] },
    { genre: 'Pop', shelves: [{ title: 'Selección' }, { title: 'Álbumes para ti' }] }];
  const shelves = genreShelfTitles(groups);
  assert.deepEqual(shelves.map(item => item.title), ['Más indie para ti', 'Álbumes para ti', 'Más pop para ti', 'Álbumes para ti: pop']);
  assert.equal(new Set(shelves.map(item => item.key)).size, 4);
  assert.equal(shelves[3].shelf, groups[1].shelves[1]);
});
