import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { askSource, forgetSourceHealth, onSourceHealth, sourceState } from '../src/services/sourceHealth.js';

const failing = (properties = {}) => () => Promise.reject(Object.assign(new Error('no'), properties));

beforeEach(forgetSourceHealth);

test('nothing is said of a source that has not been asked', () => {
  assert.equal(sourceState('deezer'), undefined);
});

test('a source works when it has answered, and what it answers is given back', async () => {
  assert.equal(await askSource('deezer', async () => 'songs'), 'songs');
  assert.equal(sourceState('deezer').state, 'works');
  assert.equal(sourceState('audius'), undefined);
});

test('that it does not have something is an answer; that it asks for a rest, refuses or keeps quiet is not', async () => {
  for (const [error, state] of [[{ status: 404 }, 'works'], [{ status: 400 }, 'works'], [{ status: 429 }, 'busy'], [{ status: 503 }, 'busy'],
    [{ busy: true }, 'busy'], [{ status: 403 }, 'down'], [{ status: 500 }, 'down'], [{}, 'down']]) {
    forgetSourceHealth();
    // The error goes on to whoever asked.
    await assert.rejects(askSource('lrclib', failing(error)), /no/);
    assert.equal(sourceState('lrclib').state, state, JSON.stringify(error));
  }
});

test('what is cancelled by whoever asked says nothing of the source', async () => {
  await askSource('radio', async () => 1);
  const { at } = sourceState('radio');
  await assert.rejects(askSource('radio', failing({ name: 'AbortError' }), () => true));
  assert.deepEqual(sourceState('radio'), { state: 'works', at });
  // Its time ran out, and nobody cancelled it.
  await assert.rejects(askSource('radio', failing({ name: 'AbortError' }), () => false));
  assert.equal(sourceState('radio').state, 'down');
});

test('who listens is told of each answer until they leave', async () => {
  let told = 0;
  const leave = onSourceHealth(() => told++);
  await askSource('coverart', async () => 1);
  await askSource('coverart', async () => 2);
  assert.equal(told, 2);
  leave();
  await askSource('coverart', async () => 3);
  assert.equal(told, 2);
});
