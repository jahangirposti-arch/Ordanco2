import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packSession, readSongs, refreshMetadata, songsToAsk, songsToKeep, unpackSession } from '../src/playback/savedSession.js';
import { queueSections } from '../src/playback/playbackQueue.js';
import { remotePlaceholder } from '../src/catalog/remoteCatalog.js';

const song = (index, more = {}) => ({ id: 'youtube:song' + String(index).padStart(7, '0'), providerId: 'youtube', title: 'Canción ' + index,
  artist: 'Artista ' + index, duration: 100 + index, artworkUrl: `https://lh3.googleusercontent.com/${index}=w544-h544-l90-rj`, ...more });
const songs = count => Array.from({ length: count }, (_, index) => song(index));
const none = new Set();
const session = (tracks, more = {}) => ({ current: tracks[0], history: [], heard: [tracks[0]], order: tracks, upNext: tracks.slice(1), shuffle: false, ...more });
const device = more => ({ songs: [], localTracks: [], knownTracks: [], findRecordings: async () => [], recall: async () => [], ...more });

test('a session comes back whole from the device: titles, covers, order and the parts of its queue', async () => {
  const [now, byHand, next, radio] = songs(4);
  const full = session([now, next], { upNext: [{ ...byHand, queued: true }, next, { ...radio, recommended: true }], order: [now, next] });
  const raw = packSession(full, 42, 180, false, none);
  const kept = readSongs(JSON.stringify(songsToKeep(full, none, [], none)));
  const { session: back, seconds, toCheck } = await unpackSession(raw, device({ songs: kept, recall: () => assert.fail('nothing is missing') }));
  assert.equal(seconds, 42);
  assert.deepEqual(toCheck, []);
  assert.deepEqual([back.current.title, back.current.artist, back.current.artworkUrl], [now.title, now.artist, now.artworkUrl]);
  const parts = queueSections(back.upNext);
  assert.deepEqual([parts.queued, parts.next, parts.recommended].map(list => list.map(track => track.id)), [[byHand.id], [next.id], [radio.id]]);
  assert.deepEqual(songsToAsk(back, none), []);
});

test('none of the songs of a long queue is lost when nobody on the device knows them', async () => {
  const all = songs(700);
  const { session: back } = await unpackSession(packSession(session(all), 0, 100, false, none), device());
  assert.equal(back.upNext.length, 699);
  assert.ok(back.upNext.every(track => track.metadataPending && track.isPlayable !== false));
  // The first to be asked for are the one that is there and the ones that follow it.
  assert.deepEqual(songsToAsk(back, none).slice(0, 3), all.slice(0, 3).map(track => track.id));

  // The catalogue has answered about the first hundred, one of them no longer exists, and has not got to the rest.
  const ids = new Set(songsToAsk(back, none));
  const answer = [...all.slice(0, 100).filter((_, index) => index !== 5), ...all.slice(100).map(track => remotePlaceholder(track.id, true))];
  const refreshed = refreshMetadata({ ...back, repeat: 'off', revision: 1 }, answer, ids);
  assert.equal(refreshed.current.title, all[0].title);
  assert.equal(refreshed.upNext.length, 698);
  assert.ok(!refreshed.upNext.some(track => track.id === all[5].id));
  assert.equal(songsToAsk(refreshed, none).length, 600);
});

test('what the library knows is not written twice, and a long queue is not written again for each song', () => {
  const all = songs(700);
  const known = all.slice(0, 50);
  const first = songsToKeep(session(all), none, known, none);
  assert.equal(first.length, 400);
  assert.equal(first[0].id, all[50].id);
  const kept = new Set(first.map(track => track.id));
  assert.equal(songsToKeep(session(all), none, known, kept), null);
  assert.equal(songsToKeep(session(all.slice(1)), none, known, kept), null, 'the next song');
  assert.ok(songsToKeep(session([song(900), ...all]), none, known, kept).some(track => track.id === song(900).id));
  // Of the songs of Audius the library only keeps the id.
  const audius = { id: 'audius:AbC', providerId: 'audius', title: 'Una', artist: 'Alguien', source: { uri: 'https://node.example/x?signature=secret' } };
  const [written] = songsToKeep(session([audius]), none, [audius], none);
  assert.equal(written.title, 'Una');
  assert.ok(!JSON.stringify(written).includes('secret'));
});

test('neither the songs of a private session nor the ones that are pending are written', () => {
  const [now, secret, next] = songs(3);
  const full = { current: now, history: [secret], heard: [secret, now], order: [now], upNext: [remotePlaceholder(next.id, true)], shuffle: false };
  assert.deepEqual(songsToKeep(full, new Set([secret.id]), [], none).map(track => track.id), [now.id]);
  assert.ok(!packSession(full, 0, 0, false, new Set([secret.id])).includes(secret.id));
});

test('a damaged list of songs leaves the session with what the rest of the device knows', async () => {
  for (const raw of [null, '', '{', '{}', '[null, 3, {"id":"youtube:song0000001"}]']) assert.deepEqual(readSongs(raw), []);
  const [now, next] = songs(2);
  const back = await unpackSession(packSession(session([now, next]), 0, 0, false, none), device({ knownTracks: [now], recall: async ids => {
    assert.deepEqual(ids, [next.id]);
    return [next];
  } }));
  assert.deepEqual([back.session.current, back.session.upNext[0]].map(track => track.title), [now.title, next.title]);
  await assert.rejects(unpackSession('{', device()));
  assert.equal(await unpackSession('null', device()), null);
});

test('the marks of the queue stay on the songs whose details arrive later', () => {
  const [now, byHand, radio] = songs(3);
  const upNext = [{ ...remotePlaceholder(byHand.id, true), queued: true }, { ...remotePlaceholder(radio.id, true), recommended: true }];
  const refreshed = refreshMetadata({ current: now, history: [], heard: [now], order: [now], upNext, shuffle: false, repeat: 'all', revision: 7 },
    [byHand, radio], new Set([byHand.id, radio.id]));
  assert.deepEqual(refreshed.upNext, [{ ...byHand, queued: true }, { ...radio, recommended: true }]);
  assert.deepEqual([refreshed.repeat, refreshed.revision, refreshed.current], ['all', 7, now]);
});

test('a song of an open catalogue is checked again, and stays as it was when nothing is known of it', async () => {
  const audius = { id: 'audius:AbC', providerId: 'audius', title: 'Antes', artist: 'Alguien', duration: 90 };
  const { session: back, toCheck } = await unpackSession(packSession(session([audius, song(1)]), 0, 0, false, none), device({ songs: [audius, song(1)] }));
  assert.deepEqual(toCheck, [audius.id]);
  assert.deepEqual(songsToAsk(back, new Set(toCheck)), [audius.id]);
  const now = { ...back, repeat: 'off', revision: 1 };
  assert.equal(refreshMetadata(now, [{ ...audius, title: 'Ahora' }], new Set(toCheck)).current.title, 'Ahora');
  assert.equal(refreshMetadata(now, [], new Set(toCheck)).current.title, 'Antes');
  assert.equal(refreshMetadata(now, [remotePlaceholder(audius.id, true)], new Set(toCheck)).current.title, 'Antes');
});
