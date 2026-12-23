import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findLyrics, getSyncedLyrics, lineAt, parseLrc } from '../src/services/syncedLyrics.js';

test('LRC lines are read in time order, with repeated timestamps, offsets and one mark per instrumental break', () => {
  const lines = parseLrc(['[ar:Someone]', '[offset:+500]', '[00:12.50]Primera', '[00:05.00][01:05.25]Estribillo', '[00:20.00]', '[00:21.00]',
    '[00:30.00]Última'].join('\n'));
  assert.deepEqual(lines.map(line => [Number(line.time.toFixed(2)), line.text]), [
    [4.5, 'Estribillo'], [12, 'Primera'], [19.5, ''], [29.5, 'Última'], [64.75, 'Estribillo'],
  ]);
  assert.deepEqual(parseLrc(undefined), []);
});

test('the sung line is the last one that has started', () => {
  const lines = parseLrc('[00:01.00]a\n[00:04.00]b\n[00:09.00]c');
  assert.equal(lineAt(lines, 0), -1);
  assert.equal(lineAt(lines, 1), 0);
  assert.equal(lineAt(lines, 8.99), 1);
  assert.equal(lineAt(lines, 120), 2);
});

test('one request finds the timed lyrics with the same title whose length matches the song', async () => {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    return new Response(JSON.stringify([
      { trackName: 'Otra canción', duration: 200, syncedLyrics: '[00:01.00]no' },
      { trackName: 'Flowers', duration: 250, syncedLyrics: '[00:01.00]too long' },
      { trackName: 'Flowers', duration: 201, plainLyrics: 'only plain' },
      { trackName: 'Flowers', duration: 202, syncedLyrics: '[00:01.00]We were good\n[00:03.00]We were gold', plainLyrics: 'We were good' },
    ]), { status: 200 });
  };
  const lyrics = await getSyncedLyrics({ title: 'Flowers', artist: 'Miley Cyrus feat. Nadie', duration: 200 }, { fetchImpl });
  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /track_name=Flowers&artist_name=Miley%20Cyrus$/);
  assert.deepEqual(lyrics.lines.map(line => line.text), ['We were good', 'We were gold']);
  assert.equal(lyrics.source, 'Letra: LRCLIB');

  const none = async () => new Response('[]', { status: 200 });
  assert.equal(await getSyncedLyrics({ title: 'Flowers', artist: 'Miley Cyrus' }, { fetchImpl: none }), null);
  assert.equal(await getSyncedLyrics({ title: 'Flowers' }, { fetchImpl: () => assert.fail('no request without an artist') }), null);
  await assert.rejects(getSyncedLyrics({ title: 'A', artist: 'B' }, { fetchImpl: async () => new Response('', { status: 500 }) }));
});

test('a song has no lyrics only when every source says so; one that fails is a failure', async () => {
  const timed = { lines: [{ time: 1, text: 'a' }], plain: 'a', source: 'LRCLIB' };
  const untimed = { lines: [], plain: 'de LRCLIB', source: 'LRCLIB' };
  const none = async () => null;
  const down = async () => { throw new Error('sin red'); };
  assert.equal(await findLyrics({ timed: async () => timed, plain: () => assert.fail('timed lyrics need no other source') }), timed);
  assert.deepEqual(await findLyrics({ timed: none, plain: async () => ({ text: 'texto', source: 'Catálogo' }) }), { lines: [], plain: 'texto', source: 'Catálogo' });
  // What one source has is shown even if the other could not be asked.
  assert.deepEqual(await findLyrics({ timed: down, plain: async () => ({ text: 'texto' }) }), { lines: [], plain: 'texto', source: undefined });
  assert.equal(await findLyrics({ timed: async () => untimed, plain: down }), untimed);
  assert.equal(await findLyrics({ timed: none, plain: none }), null);
  await assert.rejects(findLyrics({ timed: down, plain: none }), /sin red/);
  await assert.rejects(findLyrics({ timed: none, plain: down }), /sin red/);

  // A page that closes stops asking.
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(findLyrics({ timed: down, plain: () => assert.fail('no second request'), signal: controller.signal }));
});
