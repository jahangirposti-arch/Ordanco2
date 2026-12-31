import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relationLabel } from '../src/services/artistRelations.js';
import { countryNames } from '../src/catalog/countryNames.js';
import { releaseDay } from '../src/components/songFile.js';

test('what an artist is to another is said in the language of the app, and from the side of who is asked about', () => {
  assert.equal(relationLabel('member of band', 'forward'), 'Su grupo');
  assert.equal(relationLabel('member of band', 'backward'), 'Miembro');
  assert.equal(relationLabel('instrumental supporting musician', 'backward'), 'Músico de apoyo');
  assert.equal(relationLabel('collaboration'), 'Colaboración');
  // Whom somebody married or is the child of is in the records, and is nothing of a music app.
  for (const type of ['married', 'parent', 'sibling', 'involved with', 'one that does not exist yet']) assert.equal(relationLabel(type, 'forward'), null, type);
});

test('the day something came out is said as far as it is known', () => {
  assert.equal(releaseDay('1959-08-17'), '17 de agosto de 1959');
  assert.equal(releaseDay('1959-08'), 'agosto de 1959');
  assert.equal(releaseDay('1959'), '1959');
});

test('a country is said in the language of the app', () => {
  assert.equal(countryNames.US, 'EE. UU.');
  assert.equal(countryNames.JP, 'Japón');
  assert.equal(countryNames.SE, 'Suecia');
  for (const [code, name] of Object.entries(countryNames)) assert.match(`${code} ${name}`, /^[A-Z]{2} \p{Lu}/u);
});
