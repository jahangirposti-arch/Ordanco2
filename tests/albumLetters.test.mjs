import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artistFaces } from '../src/theme/artistFaces.js';
import { albumLetters, knownAlbums, moodLooks, moodWords, moodsOf, saysItself } from '../src/theme/albumLetters.js';
import { keyOf } from '../src/theme/artistLetters.js';
import { getDeezerAlbumGenre, clearDeezerCache } from '../src/services/deezerService.js';

const pair = letters => letters && `${letters.face}.${letters.cut}`;
const facesOf = (...moods) => new Set(moods.flatMap(mood => moodLooks[mood]).map(look => look.split('.')[0]));

test('every pair of letters exists, and no word brings two things to mind', () => {
  for (const look of [...Object.values(moodLooks).flat(), ...Object.keys(knownAlbums)]) {
    const [face, cut] = look.split('.');
    assert.ok(artistFaces[face]?.cuts.includes(cut), look);
  }
  const all = Object.values(moodWords).flatMap(list => list.split(' '));
  assert.deepEqual(all.filter((word, index) => all.indexOf(word) !== index), []);
  for (const [mood, list] of Object.entries(moodWords)) {
    assert.ok(moodLooks[mood], mood);
    for (const word of list.split(' ')) assert.match(word, /^[a-z0-9]+\*?$/, word);
  }
});

test('the best known albums have the letters chosen for them, in any of their editions', () => {
  const albums = Object.entries(knownAlbums).flatMap(([letters, list]) => list.map(album => [album, letters]));
  assert.equal(new Set(albums.map(([album]) => album)).size, albums.length);
  for (const [album, letters] of albums) {
    const [title, artist] = album.split('/').map(part => part.trim());
    assert.equal(keyOf(title), title);
    assert.equal(keyOf(artist), artist);
    assert.equal(pair(albumLetters({ title, artist })), letters, album);
  }
  assert.equal(pair(albumLetters({ title: 'Thriller 25 (Super Deluxe Edition)', artist: 'Michael Jackson' }))?.split('.')[0] in artistFaces, true);
  assert.equal(pair(albumLetters({ title: "Sgt. Pepper's Lonely Hearts Club Band (Remastered)", artist: 'The Beatles' })), 'Ewert.ramp');
  assert.equal(pair(albumLetters({ title: 'GUTS (spilled)', artist: 'Olivia Rodrigo' })), 'RockSalt.tint');
  assert.equal(pair(albumLetters({ title: "1989 (Taylor's Version)", artist: 'Taylor Swift' })), 'PermanentMarker.tilt');
  assert.notEqual(pair(albumLetters({ title: 'Bad', artist: 'Otra Banda' })), 'PermanentMarker.ramp');
});

test('a title says what its letters are', () => {
  const says = (title, ...moods) => {
    assert.ok(saysItself({ title }), title);
    for (const artist of ['Uno', 'Dos', 'Tres', 'Cuatro']) assert.ok(facesOf(...moods).has(albumLetters({ title, artist, genre: 152, year: 1994 }).face), title);
  };
  says('Sangre y Muerte', 'horror');
  says('Luces de Neón', 'neon');
  says('Buenas noches', 'neon');
  says('Verano en la playa', 'summer');
  says('Cartas de amor', 'written', 'love');
  says('Reyes y reinas', 'gold');
  says('Cowboys', 'western');
  says('Winter Songs', 'ice');
  says('El infierno', 'fire');
  says('Flores', 'nature');
  says('Robots', 'digital');
  says('1984', 'eighties');
  // Words that only look like another one.
  assert.deepEqual([...moodsOf('Hello')], []);
  assert.deepEqual([...moodsOf('Un año sin ti')], []);
  assert.deepEqual([...moodsOf('Santana')], []);
  assert.deepEqual([...moodsOf('Principios')], []);
  assert.deepEqual([...moodsOf('The Start')], []);
  assert.deepEqual([...moodsOf('Saturday')], [['party', 1]]);
});

test('without a word in the title, the genre, the years and the songs do', () => {
  const title = 'Quince', by = ['Ana', 'Luis', 'Marta', 'Pablo', 'Nuria', 'Iván'];
  assert.equal(saysItself({ title }), false);
  for (const artist of by) {
    assert.ok(facesOf('metal', 'gothic').has(albumLetters({ title, artist, genre: 464 }).face));
    assert.ok(facesOf('elegant').has(albumLetters({ title, artist, genre: 98, year: 2020 }).face));
    assert.ok(facesOf('pop', 'eighties').has(albumLetters({ title, artist, genre: 132, year: 1985 }).face));
    assert.ok(facesOf('fifties').has(albumLetters({ title, artist, year: 1957 }).face));
    assert.ok(facesOf('groovy').has(albumLetters({ title, artist, genre: 165, year: 1972 }).face));
    assert.ok(facesOf('metal').has(albumLetters({ title, artist, genre: 464, year: 1972 }).face));
    assert.ok(facesOf('love').has(albumLetters({ title: 'Mi corazón', artist, genre: 132, year: 1985 }).face));
    assert.ok(facesOf('ice').has(albumLetters({ title, artist, genre: 152, songs: ['Navidad', 'Noche de nieve', 'Frío', 'Hielo', 'Otra cosa'] }).face));
  }
  // Those of one mood are not all the same, and one album always is.
  assert.ok(new Set(by.map(artist => pair(albumLetters({ title, artist, genre: 464 })))).size > 2);
  assert.deepEqual(albumLetters({ title: 'Órbita', artist: 'Ana', genre: 106 }), albumLetters({ title: 'ORBITA ', artist: 'ana', genre: 106 }));
  assert.ok(albumLetters({ title: 'x', artist: undefined }));
  for (const name of ['정규', '', undefined]) assert.equal(albumLetters({ title: name, artist: 'Ana' }), null);
});

test('the genre of an album is that of its best known edition, and never the one of another', async () => {
  clearDeezerCache();
  const album = (title, name, genre_id) => ({ title, artist: { name }, genre_id });
  const answer = list => async () => ({ ok: true, json: async () => ({ data: list }) });
  const ask = (title, artist, list) => { clearDeezerCache(); return getDeezerAlbumGenre({ title, artist }, { fetchImpl: answer(list) }); };
  assert.equal(await ask('Legend', 'Bob Marley', [album('Legend', 'Bob Marley & The Wailers', -1), album('Legend (Deluxe Edition)', 'Bob Marley & The Wailers', 144)]), 144);
  assert.equal(await ask('Senderos de Traición', 'Héroes del Silencio', [album('Senderos De Traicion', 'Heroes del Silencio', 132)]), 132);
  assert.equal(await ask('Nevermind', 'Nirvana', [album('Nevermind', 'Otra Gente', 98), album('Bleach', 'Nirvana', 152)]), null);
  assert.equal(await ask('Nevermind', '', []), null);
});
