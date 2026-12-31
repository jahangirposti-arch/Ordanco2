import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { oneByOne, songFile } from '../src/components/songFile.js';

const song = { title: 'BAILE INoLVIDABLE', artist: 'Bad Bunny', album: 'DeBÍ TiRAR MáS FOToS' };
const facts = { releaseDate: '2025-01-05', label: 'Rimas Entertainment LLC.', isrc: 'QMFMF2447057', genres: ['Latino', 'Reguetón'], tempo: 96 };

test('under the name of a song goes what everybody asks of it, in a line', () => {
  assert.equal(songFile(song, { facts, length: '6:08' }).line, 'DeBÍ TiRAR MáS FOToS · 2025 · 6:08');
  assert.equal(songFile({ ...song, album: undefined }, { facts: { album: 'Otro' } }).line, 'Otro');
  // A single is called as its song: its name is not said twice.
  assert.equal(songFile({ ...song, album: ' baile inolvidable ' }, { facts, length: '6:08' }).line, '2025 · 6:08');
  assert.equal(songFile({ ...song, album: undefined, releaseYear: 2019 }).line, '2019');
  assert.equal(songFile({ title: 'Nota de voz' }).line, '');
  // A long name has a line for itself, and what goes after it is never left alone with its dot.
  assert.equal(songFile({ ...song, album: 'Make Me Smile: The Best of Steve Harley & Cockney Rebel' }, { length: '2:58' }).line, 'Make Me Smile: The Best of Steve Harley & Cockney Rebel\n2:58');
  assert.equal(songFile({ ...song, album: 'Make Me Smile: The Best of Steve Harley & Cockney Rebel' }).line, 'Make Me Smile: The Best of Steve Harley & Cockney Rebel');
});

test('the rest is a list with only what is known', () => {
  assert.deepEqual(songFile({ title: 'Nota de voz' }).details, []);
  assert.deepEqual(songFile(song, { facts, format: 'AAC · hasta 256 kbps' }).details, [
    ['Publicación', '5 de enero de 2025'], ['Sello', 'Rimas Entertainment LLC.'], ['Género', 'Latino, Reguetón'], ['Tempo', '96 por minuto'],
    ['Formato', 'AAC · hasta 256 kbps'], ['ISRC', 'QMFMF2447057'],
  ]);
  // What the song itself says comes before what others say of it.
  assert.deepEqual(songFile({ ...song, genre: 'Salsa', isrc: 'AAAAA0000001' }, { facts, record: { isrc: 'BBBBB0000001' } }).details.slice(-3),
    [['Género', 'Salsa'], ['Tempo', '96 por minuto'], ['ISRC', 'AAAAA0000001']]);
  assert.deepEqual(songFile(song, { code: 'abc' }).details, [['Código', 'abc']]);
});

test('when a song came out first is only said of one that is older than its record', () => {
  const first = (entry, record, more) => songFile(entry, { record, ...more }).details.find(([label]) => label === 'Primera vez')?.[1];
  assert.equal(first({ title: 'Karma Police', year: 2017 }, { firstReleaseYear: 1997 }), '1997');
  assert.equal(first({ title: 'Karma Police', year: 1997 }, { firstReleaseYear: 1997 }), undefined);
  assert.equal(first(song, { firstReleaseYear: 2025 }, { facts }), undefined);
  assert.equal(first({ title: 'Karma Police' }, { firstReleaseYear: 1997 }), '1997');
});

test('a few people go one under the other, and an orchestra in a paragraph', () => {
  assert.equal(oneByOne(['a', 'b', 'c']), true);
  assert.equal(oneByOne(Array.from({ length: 6 })), true);
  assert.equal(oneByOne(Array.from({ length: 24 })), false);
});

test('what a song is goes in the card of glass, and in no other place', () => {
  const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  assert.match(read('app/Listener.js'), /dialog\?\.kind === 'info' \? <SongCard/);
  assert.doesNotMatch(read('library/PlaylistDialog.js'), /'info'|TrackInfo|SongCredits/);
  assert.doesNotMatch(read('playback/PlayerModal.js'), /'info'|TrackInfo|SongCredits/);
  // The way back closes the card before the player under it.
  assert.match(read('app/Listener.js'), /closeMenu\(\) \|\| closeCard\(\)/);
});
