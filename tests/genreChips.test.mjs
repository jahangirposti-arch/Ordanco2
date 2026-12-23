import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chipsForGenres, genreMatchesChip } from '../src/library/genreChips.js';

const chips = [
  { title: 'Relax', params: 'relax' }, { title: 'Pop', params: 'pop' }, { title: 'Reggaetón', params: 'reggaeton' },
  { title: 'Hip-hop', params: 'hiphop' }, { title: 'Dance y electrónica', params: 'dance' }, { title: 'Latina', params: 'latin' },
];

test('listening genres, often English tags, find the Spanish genre chips of Home', () => {
  assert.equal(genreMatchesChip('Hip-hop', 'rap'), true);
  assert.equal(genreMatchesChip('Dance y electrónica', 'electronic'), true);
  assert.equal(genreMatchesChip('Reggaetón', 'reggaeton'), true);
  assert.equal(genreMatchesChip('Latina', 'latin pop'), true);
  assert.equal(genreMatchesChip('Relax', 'pop'), false);
  assert.equal(genreMatchesChip('Pop', 'k-pop'), false);
});

test('the top genres pick at most two different chips, in order of listening', () => {
  const picked = chipsForGenres(chips, [{ name: 'trap' }, { name: 'hip hop' }, { name: 'Reggaeton' }, { name: 'pop' }]);
  assert.deepEqual(picked.map(entry => entry.chip.params), ['hiphop', 'reggaeton']);
  assert.deepEqual(chipsForGenres(chips, [{ name: 'jazz' }]), []);
});
