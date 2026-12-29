import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { measured } from '../scripts/face-widths.mjs';
import { artistFaces, east, knownLetters, west } from '../src/theme/artistFaces.js';
import { alongName, lettering, lettersOf, textWidth, twoParts } from '../src/theme/artistLetters.js';

const names = [...Array(400).keys()].map(index => ['Luz', 'Los', 'Kid', 'Nova', 'The', 'Mar', 'Dúo', 'Gran'][index % 8] + ' ' + (index * 7919).toString(36));
const phone = { width: 353, tallest: 58 };

test('the figures of the faces are those of their files, and every file has its face and its licence', () => {
  const files = measured();
  assert.deepEqual(Object.keys(artistFaces).sort(), Object.keys(files).sort());
  const licences = readFileSync(new URL('../assets/fonts/artists/LICENSES.txt', import.meta.url), 'utf8');
  const loaded = readFileSync(new URL('../src/theme/artistFonts.js', import.meta.url), 'utf8');
  for (const [name, { cuts, ...face }] of Object.entries(artistFaces)) {
    assert.deepEqual(face, files[name], name);
    assert.ok(cuts.length > 1, name);
    assert.ok(licences.includes(name), name);
    assert.ok(loaded.includes(`Artist${name}: require('../../assets/fonts/artists/${name}.ttf')`), name);
  }
});

test('an artist always has the same letters, however the name is written, and different ones have different letters', () => {
  assert.deepEqual(lettersOf('Rosalía'), lettersOf('ROSALIA '));
  assert.deepEqual(lettersOf('Un Nombre Cualquiera'), lettersOf('un nombre  cualquiera'));
  const seen = new Map();
  for (const name of names) {
    const { face, cut } = lettersOf(name);
    assert.ok(artistFaces[face].cuts.includes(cut));
    seen.set(`${face}.${cut}`, (seen.get(`${face}.${cut}`) ?? 0) + 1);
  }
  // Four hundred names share out nearly everything there is, and nothing stands for more than a few of them.
  assert.ok(new Set([...seen.keys()].map(key => key.split('.')[0])).size > 70);
  assert.ok(seen.size > 140);
  assert.ok(Math.max(...seen.values()) < 14);
});

test('those chosen by hand exist, and nobody is in two places', () => {
  const all = Object.entries(knownLetters).flatMap(([letters, own]) => own.map(name => [name, letters]));
  assert.equal(new Set(all.map(([name]) => name)).size, all.length);
  for (const [name, letters] of all) {
    const [face, cut] = letters.split('.');
    assert.ok(artistFaces[face], letters);
    assert.ok(artistFaces[face].cuts.includes(cut), letters);
    const found = lettersOf(name);
    assert.deepEqual({ face: found.face, cut: found.cut }, { face, cut });
  }
  assert.equal(lettersOf('Metallica').face, 'MetalMania');
  assert.equal(lettersOf('AC/DC').face, 'UnifrakturCook');
});

test('a name no face can write stays in the face of the phone, and one from the east of Europe gets a face that has its letters', () => {
  for (const name of ['방탄소년단', '宇多田ヒカル', 'Кино', '', undefined, '✨']) assert.equal(lettersOf(name), null);
  for (const name of ['Antonín Dvořák', 'Łona', 'Şebnem Ferah', 'Niña Pastori', 'Ñengo Flow', 'Łąki Łan', ...[...west + east].map(letter => 'Ab' + letter)]) {
    const { lacks } = artistFaces[lettersOf(name).face];
    assert.ok(![...name].some(char => lacks.includes(char)), name);
  }
  assert.ok(lettersOf('Mägo de Oz') && lettersOf('Mø') && lettersOf('Sigur Rós'));
});

test('a name fills its line without leaving it, in three lines at most, and is never tiny', () => {
  for (const name of [...names, 'Red Hot Chili Peppers', 'Orquesta Sinfónica de Radio Televisión Española', 'a-ha', 'U2', 'Supercalifragilistico', 'Panic! At The Disco']) {
    const letters = lettersOf(name);
    for (const room of [phone, { width: 272, tallest: 58 }, { width: 620, tallest: 84 }]) {
      const drawn = lettering(name, letters, room);
      const face = artistFaces[letters.face];
      assert.ok(drawn.lines.length <= 3);
      for (const line of drawn.lines) assert.ok(textWidth(face, line, drawn.letterSpacing / drawn.size) * drawn.size <= room.width, name);
      assert.ok(drawn.size * face.up <= room.tallest + 1);
      if (room === phone) assert.ok(drawn.size * face.up >= 17, `${name}: ${drawn.size}`);
      // The line holds its letters: what they stand out of it is what is added round them.
      assert.ok(drawn.lineHeight + drawn.over + drawn.under >= drawn.size * face.up);
      assert.equal(drawn.lines.join(' ').toLowerCase(), name.toLowerCase());
    }
  }
});

test('a long name keeps letters that can be read, and one that is endless is known to be small', () => {
  const names = ['Florence and the Machine', 'Orquesta Filarmónica de Londres', 'Tom Petty and the Heartbreakers', 'Royal Philharmonic Orchestra', 'Bob Marley & The Wailers', 'La Oreja de Van Gogh', 'Red Hot Chili Peppers',
    'Nick Cave and the Bad Seeds'];
  for (const name of names) assert.ok(lettering(name, lettersOf(name), { width: 345, tallest: 60 }).tall >= 18, name);
  const endless = 'The Most Honourable Grand Orchestra of All the Friends of the Neighbourhood and Their Good Old Company';
  const drawn = lettering(endless, lettersOf(endless), { width: 345, tallest: 60 });
  assert.ok(drawn.lines.length <= 3 && drawn.tall > 5);
});

test('what stands behind a name comes from the farthest to the nearest, and has its room', () => {
  for (const [cut, copies] of [['relief', 3], ['echo', 3]]) for (const width of [272, 353, 620]) {
    const { behind, room, fall } = lettering('Queen', { face: 'Bungee', cut }, { width, tallest: 58 });
    assert.ok(behind.length >= copies);
    behind.slice(1).forEach(({ x, y }, index) => assert.ok(x < behind[index].x && y < behind[index].y && x > 0));
    assert.ok(room >= behind[0].x && fall === behind[0].y);
  }
  assert.deepEqual(lettering('Queen', { face: 'Bungee', cut: 'duo' }, phone).behind, []);
  assert.ok(lettering('Queen', { face: 'Ballet', cut: 'plain' }, phone).room > 60, 'its long strokes are not cut');
});

test('a name that changes colour letter by letter goes the whole way in every line', () => {
  const letters = alongName(['Pink', 'Floyd']);
  assert.equal(letters.map(({ text }) => text).join(''), 'Pink\nFloyd');
  assert.deepEqual([letters[0].along, letters[3].along, letters[4].along, letters.at(-1).along], [0, 1, 0, 1]);
  assert.deepEqual(alongName(['X']), [{ text: 'X', along: 0 }]);
});

test('a name in two colours is still the whole name', () => {
  assert.deepEqual(twoParts(['Dua Lipa']), [{ text: 'Dua ', second: false }, { text: 'Lipa', second: true }]);
  assert.deepEqual(twoParts(['Red Hot', 'Peppers']).map(part => part.text).join(''), 'Red Hot\nPeppers');
  assert.equal(twoParts(['Queen']).map(part => part.text).join(''), 'Queen');
  assert.equal(twoParts(['Queen'])[0].second, true);
});
