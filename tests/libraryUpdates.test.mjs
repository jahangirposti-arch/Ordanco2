import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distinctCovers } from '../src/components/distinctCovers.js';
import { createLibraryBackup, initialLibrary, restoreLibraryBackup, updatePreferences } from '../src/library/listeningLibrary.js';
import { importSource, importedBefore, newSongs, newTracks } from '../src/library/playlistUpdate.js';
import { swipeActionFor } from '../src/library/swipeActions.js';
import { discographySections, releaseKind } from '../src/services/discography.js';
import { parsePlaylistLink, playlistUrl } from '../src/services/playlistImport.js';

test('a playlist remembers its origin, so that importing it again finds it', () => {
  const spotify = 'https://open.spotify.com/intl-es/playlist/37i9dQZF1DWXRqgorJj26U?si=abc';
  const source = importSource({ link: parsePlaylistLink(spotify) });
  assert.equal(source, 'https://open.spotify.com/playlist/37i9dQZF1DWXRqgorJj26U');
  for (const link of [source, 'https://music.youtube.com/playlist?list=PLabcdefghij', 'https://music.youtube.com/browse/MPREb_abc123']) {
    const target = parsePlaylistLink(link);
    assert.deepEqual(parsePlaylistLink(playlistUrl(target)), target, 'its link reads the same');
  }
  assert.equal(importSource({ name: 'Verano.csv' }), 'archivo:Verano.csv');

  const lists = [{ id: 'a', title: 'Rock' }, { id: 'b', title: 'Otra', source }, { id: 'c', title: 'Verano', source: 'archivo:otro.csv' }];
  assert.deepEqual(importedBefore(lists, source, 'Rock'), { list: lists[1], certain: true }, 'the source decides, whatever it is called now');
  assert.deepEqual(importedBefore(lists, 'x', ' rock '), { list: lists[0], certain: false }, 'one with that name and no known origin is only a guess');
  assert.equal(importedBefore(lists, 'x', 'Verano'), null, 'another playlist that came from elsewhere is not touched');
  const library = { ...initialLibrary, lists: [{ ...lists[1], ids: [] }] };
  assert.equal(restoreLibraryBackup(initialLibrary, JSON.stringify(createLibraryBackup(library))).lists[0].source, source, 'it travels in the backup');
});

test('only what is new in the playlist is added, and only that is looked for', () => {
  const known = [{ id: 'youtube:1', title: 'Bohemian Rhapsody (Remastered 2011)', artist: 'Queen', duration: 354 }];
  const songs = [{ title: 'Bohemian Rhapsody', artist: 'Queen', duration: 355 }, { title: 'Bohemian Rhapsody', artist: 'Panic! At The Disco', duration: 362 },
    { title: 'Innuendo', artist: 'Queen' }];
  assert.deepEqual(newSongs(songs, known).map(song => song.artist + ' ' + song.title), ['Panic! At The Disco Bohemian Rhapsody', 'Queen Innuendo']);
  assert.deepEqual(newTracks([known[0], { id: 'youtube:2', title: 'Innuendo', artist: 'Queen', duration: 390 }], known).map(track => track.id), ['youtube:2']);
});

test('a collage never shows the same cover twice', () => {
  const art = name => 'https://lh3.googleusercontent.com/' + name;
  const tracks = [
    { id: '1', artworkUrl: art('a=w544-h544-l90-rj') }, { id: '2', artworkUrl: art('a=w120-h120-l90-rj') },
    { id: '3', albumId: 'X', artworkUrl: art('b') }, { id: '4', albumId: 'X', artworkUrl: art('c') },
    { id: '5' }, { id: '6', artworkAsset: 7 }, { id: '7', artworkUrl: art('d') },
  ];
  assert.deepEqual(distinctCovers(tracks).map(track => track.id), ['1', '3', '5', '6']);
  assert.deepEqual(distinctCovers(tracks.slice(0, 2)).map(track => track.id), ['1'], 'one album is one cover');
});

test('each side does what was chosen for it', () => {
  const library = updatePreferences(initialLibrary, { swipeRight: 'playlist', swipeLeft: 'borrar todo' });
  assert.deepEqual([library.preferences.swipeRight, library.preferences.swipeLeft], ['playlist', 'favorite'], 'an unknown action is ignored');
  assert.equal(swipeActionFor('next').label, 'Siguiente');
  assert.equal(swipeActionFor('none'), null);
});

test('a discography is told apart in albums, singles, live records and compilations', () => {
  const group = (primaryType, ...secondaryTypes) => ({ primaryType, secondaryTypes });
  assert.deepEqual([group('Album'), group('Album', 'Soundtrack'), group('EP'), group('Single', 'Live'), group('Album', 'Compilation', 'Live'),
    group('Album', 'Compilation'), group('Album', 'Interview'), group('Broadcast')].map(releaseKind),
  ['albums', 'albums', 'singles', 'live', 'live', 'compilations', 'others', 'others']);
  // Kept on the device by an earlier version.
  assert.deepEqual([{ typeLabel: 'Álbum · Live' }, { typeLabel: 'Álbum' }, { typeLabel: 'Single' }].map(releaseKind), ['live', 'albums', 'singles']);
  const sections = discographySections([group('Single'), group('Album', 'Live'), group('Album')]);
  assert.deepEqual(sections.map(section => section.id), ['albums', 'singles', 'live'], 'albums first, and no empty part');
});
