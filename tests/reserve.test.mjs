import assert from 'node:assert/strict';
import test from 'node:test';
import { deezerExcerpt, deezerHome, deezerProvider, isDeezerOffset, searchDeezer } from '../src/catalog/providers/deezer.js';
import { withReserve } from '../src/catalog/reserve.js';
import { clearDeezerCache } from '../src/services/deezerService.js';
import { findInSource, valueAt } from '../src/services/openSources.js';
import { createHealth } from '../src/services/youtubeHealth.js';
import { readResultsPage } from '../src/services/youtubePage.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const json = body => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
const raw = (id, title = 'Canción ' + id, extra = {}) => ({ id, title, duration: 200, isrc: 'ES000000000' + id, artist: { id: 7, name: 'Alguien' },
  album: { id: 9, title: 'Un disco', cover_medium: 'https://cdn.example/m.jpg', cover_big: 'https://cdn.example/b.jpg', cover_xl: 'https://cdn.example/x.jpg' }, ...extra });

test.beforeEach(() => clearDeezerCache());

test('while the first answers, the reserve is not asked', async () => {
  let asked = 0;
  const health = createHealth();
  assert.equal(await withReserve(async () => 'first', async () => { asked++; return 'second'; }, { health, patience: 50 }), 'first');
  assert.equal(asked, 0);
  assert.equal(health.failing, false);
});

test('when the first fails the reserve answers, with the reason, and it is known that the first fails', async () => {
  const health = createHealth();
  let reason;
  assert.equal(await withReserve(async () => { throw new Error('403'); }, async error => { reason = error.message; return 'second'; }, { health }), 'second');
  assert.equal(reason, '403');
  assert.deepEqual([health.failing, health.resting], [true, false], 'a quick failure costs nothing: it is asked again each time');
});

test('one that takes too long is not waited for, and one that answers first wins even if it was late', async () => {
  assert.equal(await withReserve(() => wait(300).then(() => 'first'), async () => 'second', { patience: 20 }), 'second');
  assert.equal(await withReserve(() => wait(60).then(() => 'first'), () => wait(300).then(() => 'second'), { patience: 20 }), 'first');
  assert.equal(await withReserve(() => wait(60).then(() => 'first'), async () => null, { patience: 20 }), 'first');
});

test('with nothing from either, the error is the one of the first, and nobody is to blame', async () => {
  const health = createHealth();
  await assert.rejects(withReserve(async () => { throw new Error('first'); }, async () => null, { health }), /first/);
  await assert.rejects(withReserve(async () => { throw new Error('first'); }, async () => { throw new Error('second'); }, { health }), /first/);
  assert.equal(health.failing, false, 'without a connection nothing answers');
  await withReserve(async () => { throw new Error('gone'); }, async () => 'second', { health, counts: error => error.message !== 'gone' });
  assert.equal(health.failing, false, 'what failed was what was asked for');
});

test('what is cancelled does not go to the reserve', async () => {
  const controller = new AbortController();
  let asked = 0;
  const waiting = withReserve(() => new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'AbortError' })))),
    async () => { asked++; return 'second'; }, { signal: controller.signal });
  await wait(0);
  controller.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  assert.equal(asked, 0);
});

test('after slow failures it rests for longer each time, and an answer ends it', () => {
  let time = 0;
  let told = 0;
  const health = createHealth({ now: () => time });
  health.subscribe(() => { told++; });
  health.failed(9000);
  assert.deepEqual([health.resting, health.failing, told], [true, true, 1]);
  time = 3 * 60_000;
  assert.deepEqual([health.resting, health.failing], [false, true]);
  health.failed(9000);
  time += 4 * 60_000;
  assert.equal(health.resting, true);
  health.again();
  assert.equal(health.resting, false);
  health.answered();
  assert.deepEqual([health.failing, told], [false, 2]);
});

test('the ordinary page of results gives its videos, without what is on the air', () => {
  const video = (videoId, extra = { lengthText: { simpleText: '3:20' } }) => ({ videoRenderer: { videoId, title: { runs: [{ text: 'Una } canción {' }] }, ...extra } });
  const data = { contents: { list: [{ section: { contents: [video('aaaaaaaaaaa'), video('bbbbbbbbbbb', {}), { ad: {} }, { shelf: { items: [video('ccccccccccc')] } }] } }] } };
  const page = `<html><script>var a = {};</script><script nonce="x">var ytInitialData = ${JSON.stringify(data)};</script><script>var b = {"c": 1};</script></html>`;
  assert.deepEqual(readResultsPage(page).map(entry => entry.videoId), ['aaaaaaaaaaa', 'ccccccccccc']);
  for (const wrong of ['', '<html></html>', 'ytInitialData = {"broken": ']) assert.deepEqual(readResultsPage(wrong), []);
});

test('a place of the file gives only the same recording, at a public address', async () => {
  const source = { id: 's', name: 'Un sitio', search: 'https://api.ejemplo.org/s?q={query}', list: 'data.songs', milliseconds: true, stream: 'https://api.ejemplo.org/{id}/audio', link: null,
    fields: { title: 'name', artist: 'by.name', duration: 'ms', stream: null, id: 'id' } };
  const track = { title: 'Una canción', artist: 'Alguien', duration: 200 };
  const songs = [{ id: 1, name: 'Una canción (en directo)', by: { name: 'Alguien' }, ms: 200_000 }, { id: 2, name: 'Una canción', by: { name: 'Otra persona' }, ms: 200_000 },
    { id: 3, name: 'Una canción', by: { name: 'Alguien' }, ms: 260_000 }, { id: 'a/b', name: 'Una canción', by: { name: 'Alguien' }, ms: 201_000 }];
  const asked = [];
  const fetchImpl = async url => { asked.push(url); return json({ data: { songs } }); };
  assert.deepEqual(await findInSource(source, track, { fetchImpl }), { uri: 'https://api.ejemplo.org/a%2Fb/audio', format: 'Un sitio' });
  assert.equal(asked[0], 'https://api.ejemplo.org/s?q=Una%20canci%C3%B3n%20Alguien');
  assert.equal(await findInSource(source, track, { fetchImpl: async () => json({ data: { songs: songs.slice(0, 3) } }) }), null);
  const linked = { ...source, link: 'url' };
  assert.equal(await findInSource(linked, track, { fetchImpl: async url => (url.includes('/s?') ? json({ data: { songs } }) : json({ url: 'http://192.168.0.1/a.mp3' })) }), null);
  assert.equal(valueAt({ a: [{ b: 1 }] }, 'a.0.b'), 1);
  assert.equal(valueAt({}, 'constructor.name'), undefined);
});

test('Deezer gives songs, albums and artists as the rest of the app knows them', async () => {
  const asked = [];
  const fetchImpl = async url => { asked.push(String(url)); return json({ data: [raw(1), raw(1), raw(2, 'Otra', { contributors: [{ name: 'Alguien' }, { name: 'Invitada' }] }), { id: 3 }], next: 'more' }); };
  const page = await searchDeezer('songs', 'algo', { fetchImpl });
  assert.deepEqual(page.entries.map(song => [song.id, song.artist, song.albumId, song.creatorId, song.availability]),
    [['deezer:1', 'Alguien', 'deezer:album:9', 'deezer:artist:7', 'public'], ['deezer:2', 'Alguien & Invitada', 'deezer:album:9', 'deezer:artist:7', 'public']]);
  assert.equal(page.entries[0].artworkUrl, 'https://cdn.example/b.jpg');
  assert.equal(isDeezerOffset(page.nextOffset), true);
  await searchDeezer('songs', 'algo', { fetchImpl, offset: page.nextOffset });
  assert.match(asked[1], /index=25/);
  const artists = await searchDeezer('artists', 'algo', { fetchImpl: async () => json({ data: [{ id: 7, name: 'Alguien', nb_fan: 1200, picture_big: 'https://cdn.example/images/artist//500.jpg' }] }) });
  assert.deepEqual([artists.entries[0].id, artists.entries[0].artworkUrl], ['deezer:artist:7', undefined]);
  assert.equal(deezerProvider.capabilities.search, true);
});

test('Home gets the shelves of Deezer that have something', async () => {
  const shelves = await deezerHome({ fetchImpl: async () => json({ tracks: { data: [raw(1)] }, albums: { data: [] }, artists: { data: [{ id: 7, name: 'Alguien' }] } }) });
  assert.deepEqual(shelves.map(shelf => [shelf.title, shelf.entries.length]), [['Lo más escuchado ahora', 1], ['Artistas del momento', 1]]);
});

test('the half minute of a song is asked for each time, and is of the same song', async () => {
  const asked = [];
  const fetchImpl = async url => {
    asked.push(String(url));
    return String(url).includes('/search/') ? json({ data: [raw(5, 'Una canción (Live)'), raw(6, 'Una canción')] }) : json({ ...raw(6, 'Una canción'), preview: 'https://cdnt-preview.dzcdn.net/a.mp3?hdnea=1' });
  };
  const track = { id: 'youtube:aaaaaaaaaaa', title: 'Una canción', artist: 'Alguien', duration: 200 };
  assert.deepEqual(await deezerExcerpt(track, { fetchImpl }), { uri: 'https://cdnt-preview.dzcdn.net/a.mp3?hdnea=1', format: 'Fragmento de 30 s' });
  await deezerExcerpt({ id: 'deezer:6' }, { fetchImpl });
  await deezerExcerpt({ id: 'deezer:6' }, { fetchImpl });
  assert.equal(asked.filter(url => url.endsWith('/track/6')).length, 3);
  assert.equal(await deezerExcerpt({ id: 'deezer:6' }, { fetchImpl: async () => json({ ...raw(6), preview: 'https://otro.example/a.mp3' }) }), null);
});
