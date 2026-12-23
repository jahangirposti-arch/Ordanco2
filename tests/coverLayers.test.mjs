import assert from 'node:assert/strict';
import test from 'node:test';
import { coverLayersReducer as reduce, firstLayer } from '../src/playback/coverLayers.js';

const song = id => ({ id });
const ids = layers => layers.map(layer => layer.track.id);

test('the previous cover stays until the next one has arrived and covers it', () => {
  let layers = firstLayer(song('a'));
  layers = reduce(layers, { type: 'track', track: song('b') });
  assert.deepEqual(ids(layers), ['a', 'b']);
  assert.equal(layers[1].revealed, false);
  const { key } = layers[1];
  layers = reduce(layers, { type: 'reveal', key });
  assert.deepEqual(ids(layers), ['a', 'b']);
  layers = reduce(layers, { type: 'cover', key });
  assert.deepEqual(ids(layers), ['b']);
});

test('skipping quickly drops the covers nobody saw and keeps the last one seen', () => {
  let layers = firstLayer(song('a'));
  for (const id of ['b', 'c', 'd']) layers = reduce(layers, { type: 'track', track: song(id) });
  assert.deepEqual(ids(layers), ['a', 'd']);
  assert.equal(new Set(layers.map(layer => layer.key)).size, 2);
  // A report about a cover that already left changes nothing.
  assert.equal(reduce(layers, { type: 'cover', key: 1 }), layers);
});

test('new details of the same song stay in its layer, and nothing changes without a change', () => {
  const layers = firstLayer(song('a'));
  const detailed = { id: 'a', genre: 'Rock' };
  const next = reduce(layers, { type: 'track', track: detailed });
  assert.equal(next.length, 1);
  assert.equal(next[0].track, detailed);
  assert.equal(next[0].key, layers[0].key);
  assert.equal(reduce(next, { type: 'track', track: detailed }), next);
});
