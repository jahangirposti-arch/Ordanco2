import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitTitle } from '../src/catalog/cleanTitle.js';

test('what a title carries after its name becomes a note', () => {
  assert.deepEqual(splitTitle('Runaway (Live From Coachella)'), { name: 'Runaway', note: 'Live From Coachella' });
  assert.deepEqual(splitTitle('Ruta 66 [From GTAVI Radio] (feat. Ana)'), { name: 'Ruta 66', note: 'From GTAVI Radio · feat. Ana' });
  assert.deepEqual(splitTitle('Heroes - 2017 Remaster'), { name: 'Heroes', note: '2017 Remaster' });
  assert.deepEqual(splitTitle('Song (feat. A [B])'), { name: 'Song', note: 'feat. A [B]' });
});

test('brackets and dashes that belong to the name stay', () => {
  for (const title of ["(I Can't Get No) Satisfaction", 'Runaway (U & I)', 'Anti-Hero', 'Vida - Muerte', '(Live)', '', 'Livin (La Vida)']) {
    assert.deepEqual(splitTitle(title), { name: title, note: null });
  }
  assert.deepEqual(splitTitle(undefined), { name: '', note: null });
});
