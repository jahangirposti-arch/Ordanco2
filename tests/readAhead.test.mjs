import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAhead } from '../src/library/readAhead.js';

test('what is read ahead is used once: a window opened later reads what has been saved since', async () => {
  let saved = 'as it was at the start';
  let reads = 0;
  const library = readAhead(async () => { reads++; return saved; });
  assert.equal(reads, 1, 'it does not wait to be asked');
  await library.ready;
  assert.equal(await library.take(), 'as it was at the start');
  assert.equal(reads, 1, 'and it is not read twice to open');
  // The window goes, the music does not, and a song is saved from the notification: then the app is opened again.
  saved = 'with one more song';
  assert.equal(await library.take(), 'with one more song');
  assert.equal(await library.take(), 'with one more song');
  assert.equal(reads, 3);
});

test('a first read that fails is told to whoever takes it, and the next one tries again', async () => {
  let works = false;
  const library = readAhead(async () => { if (!works) throw new Error('locked'); return 'library'; });
  await library.ready;
  await assert.rejects(library.take(), /locked/);
  works = true;
  assert.equal(await library.take(), 'library');
});
