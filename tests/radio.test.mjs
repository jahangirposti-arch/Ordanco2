import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRadioProvider, localeCountry, normalizeStation, normalizeStations } from '../src/catalog/providers/radio.js';
import { remoteCatalogId, remotePlaceholder, restoredTrack } from '../src/catalog/remoteCatalog.js';

const uuid = '00526b4f-47a3-432d-baca-f914c1273f0b';
const station = {
  stationuuid: uuid, name: '  Cope   Madrid FM ', url: 'http://example.com/old.mp3',
  url_resolved: 'https://net1-cope-rrcast.flumotion.com/cope/net1-low.mp3', homepage: 'https://cope.es/',
  favicon: 'https://static.example/cope.png', tags: 'news,talk', country: 'Spain', countrycode: 'es',
  language: 'spanish', codec: 'MP3', bitrate: 64, lastcheckok: 1, clickcount: 233,
};

test('a station needs a verified HTTPS stream and a public website to be listed', () => {
  const entry = normalizeStation(station);
  assert.equal(entry.id, `radio:${uuid}`);
  assert.equal(entry.title, 'Cope Madrid FM');
  assert.equal(entry.live, true);
  assert.equal(entry.kind, 'station');
  assert.equal(entry.availability, 'live');
  assert.equal(entry.streamUrl, station.url_resolved);
  assert.equal(entry.countryCode, 'ES');
  // The player shows it where a song has its artist.
  assert.equal(entry.artist, 'España');
  assert.equal(entry.genre, 'News');
  assert.equal(entry.streamFormatLabel, 'MP3 · 64 kbps');
  assert.equal(remoteCatalogId(entry.id), 'radio');

  assert.equal(normalizeStation({ ...station, url_resolved: 'http://insecure.example/stream', url: 'http://insecure.example/stream' }), null);
  assert.equal(normalizeStation({ ...station, homepage: '' }), null);
  assert.equal(normalizeStation({ ...station, lastcheckok: 0 }), null);
  assert.equal(normalizeStation({ ...station, stationuuid: 'not-a-uuid' }), null);
  assert.equal(normalizeStation({ ...station, url_resolved: 'https://user:secret@host.example/s' }), null);
  assert.equal(normalizeStation({ ...station, favicon: 'http://insecure.example/logo.png' }).artworkUrl, undefined);
});

test('a station is called by its name, without what is written to be found', () => {
  const names = {
    'IBIZA CHILLOUT LOUNGE - Ambient, Deep House, Balearic, Smooth Jazz': 'IBIZA CHILLOUT LOUNGE', 'Radio Swiss Jazz (AAC 192)': 'Radio Swiss Jazz',
    '0R - PIANO JAZZ LOUNGE || Jazz, Piano, Lounge': 'PIANO JAZZ LOUNGE', '- 0 N - Smooth Jazz on Radio': 'Smooth Jazz on Radio',
    '-- # TOP 100 CHARTS --- DJ MIXES -- Pop, Rock, Dance': 'TOP 100 CHARTS', '#CLUB CHARTS -> TOP 100 || IMMER AKTUELL': 'CLUB CHARTS · TOP 100',
    'Cafe Roma Lounge | Music Jazz, Ambient, Lounge and Chillout 24/7 From Rome': 'Cafe Roma Lounge', 'SOFT JAZZ: Sax, piano, guitarra y voz: cool jazz': 'SOFT JAZZ',
    'SomaFM Secret Agent (128k MP3)': 'SomaFM Secret Agent', 'SmoothJazz.com 128k mp3': 'SmoothJazz.com', 'SmoothJazz.com 64k aac+': 'SmoothJazz.com',
    'RadioBlues-Flac': 'RadioBlues', 'Le Bon Mix HiFi Flac 1411 Kbps': 'Le Bon Mix HiFi', __80_EXITOS: '80_EXITOS',
  };
  for (const [given, name] of Object.entries(names)) assert.equal(normalizeStation({ ...station, name: given }).title, name);
  for (const name of ['#1 Splash 90s Dance', 'RNE - Radio Clásica', 'KEXP: The greatest radio station in the galaxy', 'Christmas Lounge | Stupid Potato', '100% ACID JAZZ', 'RAC1 +1',
    'LOS40 Madrid (93.9FM)', 'Jazz 24 - KJEM 89.9 FM', '80 Hits Barcelona', 'Catalunya Informació (Catinfo)', '华夏之声China FM·西班牙马德里FM92.9', 'Radio 3', 'FM', '0 - 24', '???']) {
    assert.equal(normalizeStation({ ...station, name }).title, name);
  }
});

test('duplicate directory entries for the same station appear once, in ranking order', () => {
  const duplicate = { ...station, stationuuid: '11111111-2222-4333-8444-555555555555', name: 'COPE MADRID FM' };
  const other = { ...station, stationuuid: '22222222-3333-4444-8555-666666666666', name: 'LOS40 Classic' };
  assert.deepEqual(normalizeStations([station, duplicate, other, null]).map(entry => entry.title), ['Cope Madrid FM', 'LOS40 Classic']);
});

test('the listener country comes from the device locale region', () => {
  assert.equal(localeCountry('es-ES'), 'ES');
  assert.equal(localeCountry('es-419'), null);
  assert.equal(localeCountry('en_GB'), 'GB');
  assert.equal(localeCountry('zh-Hans-CN'), 'CN');
  assert.equal(localeCountry('fr'), null);
});

function json(data, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 503, json: async () => data });
}

test('a failing mirror falls back to the next one and searches stay HTTPS-only and popular first', async () => {
  const calls = [];
  const provider = createRadioProvider({
    hosts: ['https://a.example', 'https://b.example'], countryCode: 'ES',
    fetchImpl: url => {
      calls.push(url);
      return url.startsWith('https://a.example') ? Promise.reject(new Error('down')) : json([station]);
    },
  });
  const page = await provider.latest(undefined, 0);
  assert.equal(page.tracks.length, 1);
  assert.equal(page.nextOffset, null);
  const query = new URL(calls[1]).searchParams;
  assert.equal(query.get('countrycode'), 'ES');
  assert.equal(query.get('is_https'), 'true');
  assert.equal(query.get('hidebroken'), 'true');
  assert.equal(query.get('order'), 'clickcount');
  assert.equal(query.get('reverse'), 'true');

  await provider.trending({ genre: 'Jazz' });
  assert.equal(new URL(calls.at(-1)).searchParams.get('tag'), 'jazz');
  // The working mirror is remembered for the next request.
  assert.ok(calls.at(-1).startsWith('https://b.example'));
});

test('playback asks the directory for a fresh secure stream and falls back to the listed one', async () => {
  const entry = normalizeStation(station);
  let reply = { ok: 'true', url: 'https://fresh.example/live.mp3' };
  const provider = createRadioProvider({ hosts: ['https://a.example'], fetchImpl: url => {
    assert.ok(url.endsWith(`/json/url/${uuid}`));
    return reply instanceof Error ? Promise.reject(reply) : json(reply);
  } });
  assert.deepEqual(await provider.resolvePlayback(entry), { uri: 'https://fresh.example/live.mp3', format: 'MP3 · 64 kbps', lossless: false });
  reply = { ok: 'true', url: 'http://insecure.example/live.mp3' };
  assert.equal((await provider.resolvePlayback(entry)).uri, station.url_resolved);
  reply = new Error('offline');
  assert.equal((await provider.resolvePlayback(entry)).uri, station.url_resolved);
  await assert.rejects(provider.resolvePlayback({ id: `radio:${uuid}` }), /emisión segura/);
});

test('saved stations are restored by identifier and unknown ones become unavailable placeholders', async () => {
  const missing = 'radio:99999999-8888-4777-8666-555555555555';
  const provider = createRadioProvider({ hosts: ['https://a.example'], fetchImpl: url => {
    assert.equal(new URL(url).searchParams.get('uuids'), `${uuid},${missing.slice(6)}`);
    return json([station]);
  } });
  const [found, gone] = await provider.getTracks([`radio:${uuid}`, missing, 'audius:abc']);
  assert.equal(found.title, 'Cope Madrid FM');
  assert.equal(gone.isPlayable, false);
  assert.equal(gone.title, 'Emisora no disponible');
  assert.equal(remotePlaceholder(missing, true).live, true);
});

test('a restored song keeps the details of the library when the catalog does not answer', () => {
  const id = 'youtube:abcdefghijk';
  const known = { id, title: 'Marea Baja', artist: 'Lucía Fontana' };
  const fresh = { ...known, title: 'Marea Baja (2026)' };
  assert.equal(restoredTrack(id, fresh, known, false), fresh);
  assert.equal(restoredTrack(id, undefined, known, false), known);
  assert.equal(restoredTrack(id, remotePlaceholder(id, true), known, true), known);
  assert.equal(restoredTrack(id, undefined, { id }, false).title, 'Pista no disponible');
  assert.equal(restoredTrack(id, undefined, undefined, true).metadataPending, true);
  const cover = 'https://lh3.googleusercontent.com/abc=w544-h544-l90-rj';
  const back = restoredTrack(id, { ...fresh, artworkUrl: 'https://i.ytimg.com/vi/abcdefghijk/hq720.jpg' }, { ...known, artworkUrl: cover }, false);
  assert.deepEqual([back.title, back.artworkUrl], [fresh.title, cover], 'it comes back with the cover of its album');
});
