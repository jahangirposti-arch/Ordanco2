import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLibraryBackup, initialLibrary, normalizeLibrary, restoreLibraryBackup } from '../src/library/listeningLibrary.js';
import { moodLooks, moodWords } from '../src/theme/albumLetters.js';
import { artistFaces } from '../src/theme/artistFaces.js';
import { lettersOf } from '../src/theme/artistLetters.js';
import { albumsThatTell, appLetters, faceOfCover, namesItself, playlistLetters, playlistWords } from '../src/theme/playlistLetters.js';

const facesOf = (...moods) => new Set(moods.flatMap(mood => moodLooks[mood]).map(look => look.split('.')[0]));

test('every word a playlist may be called after brings one thing to mind', () => {
  const all = Object.values(playlistWords).flatMap(list => list.split(' '));
  assert.deepEqual(all.filter((word, index) => all.indexOf(word) !== index), []);
  for (const [mood, list] of Object.entries(playlistWords)) {
    assert.ok(moodLooks[mood], mood);
    // What is there twice for the same mood is there for nothing.
    const known = new Set((moodWords[mood] ?? '').split(' '));
    for (const word of list.split(' ')) {
      assert.match(word, /^[a-z0-9]+\*?$/, word);
      assert.ok(!known.has(word), word);
    }
  }
});

test('the name of a playlist says what its letters are', () => {
  const says = (title, ...moods) => {
    assert.ok(namesItself({ title }), title);
    const { face } = playlistLetters({ title });
    assert.ok(facesOf(...moods).has(face), `${title}: ${face}`);
  };
  says('Gym', 'heavy');
  says('Entrenamiento de pierna', 'heavy');
  says('Para correr', 'speed');
  says('Dormir', 'space');
  says('Mi sueño', 'space');
  says('Relax total', 'sea');
  says('Estudiar', 'elegant');
  says('Rock en español', 'rock');
  says('Años 80', 'eighties');
  says('Los 90s', 'nineties');
  says('Verano 2025', 'summer');
  says('Fiesta en casa', 'party');
  says('Coche', 'speed');
  says('Reggaetón', 'party');
  says('Rap español', 'street');
  says('Favoritas de siempre', 'gold');
  says('Navidad', 'ice');
  says('Desamor', 'sorrow');
  assert.equal(namesItself({ title: 'Prueba' }), false);
  assert.equal(namesItself({ title: 'Cosas de Ana' }), false);
});

test('a name that says nothing asks its songs, and always gets the same letters', () => {
  const title = 'Cosas de Ana';
  assert.ok(facesOf('metal').has(playlistLetters({ title, genres: [464, 464, 464] }).face));
  assert.ok(facesOf('deco').has(playlistLetters({ title, genres: [129, null, 129] }).face));
  assert.ok(facesOf('love').has(playlistLetters({ title, songs: ['Mi amor', 'Love Story', 'Besos', 'Corazón', 'Otra'] }).face));
  assert.deepEqual(playlistLetters({ title }), playlistLetters({ title }));
  assert.deepEqual(playlistLetters({ title: 'Michael Jackson' }), lettersOf('Michael Jackson'));
  assert.deepEqual(albumsThatTell([{ album: 'A', artist: 'Uno' }, { album: 'B', artist: 'Dos' }, { artist: 'Tres' }, { album: 'C', artist: 'Dos' }], 1), [{ title: 'B', artist: 'Dos' }]);
});

test('the letters that were chosen are the ones there are, and those of the app are none of these', () => {
  assert.equal(playlistLetters({ title: 'Gym', letters: 'Ballet' }).face, 'Ballet');
  assert.equal(playlistLetters({ title: 'Gym', letters: appLetters }), null);
  assert.ok(namesItself({ title: 'Prueba', letters: 'Ballet' }));
  // One that is no longer in the app, and a name that no face can write.
  assert.ok(facesOf('heavy').has(playlistLetters({ title: 'Gym', letters: 'Nada' }).face));
  assert.equal(playlistLetters({ title: '音楽', letters: 'Ballet' }), null);
  for (const face of Object.keys(artistFaces)) assert.equal(playlistLetters({ title: 'Viernes', letters: face })?.face, face);
  assert.equal(faceOfCover({ font: 'Monoton' }), 'Monoton');
  assert.equal(faceOfCover({ font: 'display' }), undefined);
  assert.equal(faceOfCover(null), undefined);
});

test('the letters of a playlist are kept with it, in its copy too', () => {
  const library = normalizeLibrary({ ...initialLibrary, lists: [{ id: 'a', title: 'Gym', ids: [], letters: 'Bungee' }, { id: 'b', title: 'Otra', ids: [], letters: 'no es una letra' }] }, true);
  assert.equal(library.lists[0].letters, 'Bungee');
  assert.equal(library.lists[1].letters, undefined);
  assert.equal(restoreLibraryBackup(initialLibrary, createLibraryBackup(library)).lists[0].letters, 'Bungee');
});
