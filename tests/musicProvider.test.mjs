import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const nativeModules = {
  'expo-file-system/legacy': `
    export const documentDirectory = 'file:///documents/';
    export const getInfoAsync = async uri => ({ exists: uri === 'file:///documents/music/listening.mp3' });
  `,
  'react-native': "export const Platform = { OS: 'ios' };",
  '../../../package.json': "export const version = '1.0.0';",
  '../../package.json': "export const version = '1.0.0';",
};

function resolveNativeModule(specifier, context, next) {
  if (Object.hasOwn(nativeModules, specifier)) {
    return { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true };
  }
  return next(specifier, context);
}

const hooks = registerHooks({ resolve: resolveNativeModule });
const {
  audiusProvider, browseMusic, getMusicProviderById, listMusicProviders, localMusicProvider, registerMusicProvider, resolvePlayback,
} = await import('../src/catalog/musicProvider.js');
const { findPlayableSource } = await import('../src/services/audioSourceService.js');
const { resetMusicBrainzForTests } = await import('../src/services/musicBrainzService.js');
hooks.deregister();

const publicTrack = {
  id: 'A120', title: 'Song', genre: 'Electronic', permalink: '/artist/song', duration: 123,
  user: {
    id: 'U1', name: 'Artist', handle: 'artist',
    profile_picture: { '150x150': 'https://art.example/artist.jpg', mirrors: ['https://mirror.example'] },
  },
  is_streamable: true, is_stream_gated: false, access: { stream: true },
  isrc: 'US-AAA-12-12345', album_backlink: { playlist_name: 'Album' }, release_date: '2025-01-10',
  artwork: {
    '480x480': 'https://art.example/track.jpg', '1000x1000': 'https://art.example/track-large.jpg',
    mirrors: ['https://mirror.example'],
  },
  license: 'CC BY 4.0',
  copyright_line: { year: '2025', text: '© Example' }, producer_copyright_line: { text: '℗ Example' },
};
const trackId = `audius:${publicTrack.id}`;
const accessInfo = { access: { stream: true }, is_stream_gated: false, stream_conditions: null };
const data = value => Response.json({ data: value });

test('MusicBrainz playback keeps the matched audio source and its HD cover options', async ({ mock }) => {
  const fetch = mock.method(globalThis, 'fetch', () => { throw new Error('The bundled recording needs no network'); });
  const mbid = '0dc5cad9-1640-477b-88f2-fc536ddc379e';
  const artwork = 'https://coverartarchive.org/release-group/f16b696b-157d-4a4e-84db-09e1b1878c16/front-1200';
  const recording = { mbid, title: 'Dream Culture', artist: 'Kevin MacLeod', duration: 214, artworkLargeUrls: [artwork] };
  const local = { id: 'cc-dream-culture', title: recording.title, artist: recording.artist, duration: 214, source: 12 };
  const track = await findPlayableSource(recording, { localTracks: [local], lookupDetails: true });
  assert.equal(track.id, local.id);
  assert.equal(track.musicBrainzId, mbid);
  assert.deepEqual(track.artworkLargeUrls, [artwork]);
  assert.equal(await resolvePlayback(track), local.source);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a recording lookup can verify a search result that omitted its duration and ISRC', async ({ mock }) => {
  resetMusicBrainzForTests();
  const mbid = '0dc5cad9-1640-477b-88f2-fc536ddc379e';
  const isrc = 'USUAN1300046';
  const fetch = mock.method(globalThis, 'fetch', url => {
    assert.equal(new URL(url).pathname, `/ws/2/recording/${mbid}`);
    return Response.json({ id: mbid, title: 'Dream Culture', isrcs: [isrc] });
  });
  const recording = { mbid, title: 'Dream Culture', artist: 'Kevin MacLeod' };
  const unverified = { id: 'audius:Wrong', title: recording.title, artist: recording.artist, isrc: 'USUAN9999999' };
  const verified = { ...unverified, id: 'audius:Right', isrc };
  try {
    const track = await findPlayableSource(recording, { candidates: [unverified, verified], lookupDetails: true });
    assert.equal(track.id, verified.id);
    assert.equal(fetch.mock.callCount(), 1);
  } finally {
    resetMusicBrainzForTests();
  }
});

test('discovery normalizes provider metadata and excludes tracks with access restrictions', async ({ mock }) => {
  const fetch = mock.method(globalThis, 'fetch', async () => data([
    publicTrack,
    { ...publicTrack, id: 'Gated', is_stream_gated: true },
    { ...publicTrack, id: 'Unlisted', is_unlisted: true },
    { ...publicTrack, id: 'Whitelisted', allowed_api_keys: [] },
    { ...publicTrack, id: 'TrueRemix', remix_of: { tracks: [{ parent_track_id: 'Original' }] } },
    { ...publicTrack, id: 'Edited', title: 'Song [Radio Edit]' },
    { ...publicTrack, id: 'ShortMix', title: 'Festival Mini Mix' },
    { ...publicTrack, id: 'Unofficial', title: 'Song Example Remix (Official Audio)' },
    { ...publicTrack, id: 'Shortened', title: 'Song (Trailer)' },
    { ...publicTrack, id: 'Speed', orig_filename: 'song_sped_up.mp3' },
    { ...publicTrack, id: 'PreviewOnly', is_preview_only: true },
    { ...publicTrack, id: 'Original', title: 'Song (Original Mix)', duration: 20,
      is_streamable: undefined, preview_cid: 'separate-preview' },
  ]));
  const page = await browseMusic({ mode: 'genre', query: 'Hip-Hop/Rap' });
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get('genre'), 'Hip-Hop/Rap');
  assert.deepEqual(page.tracks.map(track => track.id), [trackId, 'audius:Original']);
  const [track] = page.tracks;
  assert.equal(track.id, trackId);
  assert.equal(track.providerId, 'audius');
  assert.equal(track.externalId, 'A120');
  assert.equal(track.album, 'Album');
  assert.equal(track.isrc, 'USAAA1212345');
  assert.equal(track.releaseYear, 2025);
  assert.equal(track.copyright, '2025 © Example');
  assert.equal(track.recordingCopyright, '℗ Example');
  assert.equal(track.license, 'CC BY 4.0');
  assert.equal(track.audiusUrl, 'https://audius.co/artist/song');
  assert.equal(track.artworkUrls[1], 'https://mirror.example/track.jpg');
  assert.equal(track.artworkLargeUrls[0], 'https://art.example/track-large.jpg');
  assert.equal(track.artworkLargeUrls[1], 'https://mirror.example/track-large.jpg');
  assert.equal(track.creatorArtworkUrl, 'https://art.example/artist.jpg');
  assert.equal(track.creatorArtworkUrls[1], 'https://mirror.example/artist.jpg');
});

test('playback resolves the official endpoint only after fresh public checks', async ({ mock }) => {
  let trackDetail = publicTrack;
  let permission = accessInfo;
  const fetch = mock.method(globalThis, 'fetch', async url => data(new URL(url).pathname.endsWith('/access-info')
    ? permission : trackDetail));
  const cachedTrack = await audiusProvider.getTrack(trackId);
  const legacyTrack = { ...cachedTrack, source: { uri: 'https://stale.example/audio.mp3' } };
  assert.deepEqual(await resolvePlayback(legacyTrack), { uri: 'https://api.audius.co/v1/tracks/A120/stream?app_name=FolioFM' });
  assert.equal(fetch.mock.callCount(), 3);

  for (const change of [{ is_unlisted: true }, { allowed_api_keys: [] }, { is_streamable: false }, { title: 'Song (Remix)' }]) {
    trackDetail = { ...publicTrack, ...change };
    const before = fetch.mock.callCount();
    await assert.rejects(resolvePlayback(legacyTrack), { code: 'permission_denied' });
    assert.equal(fetch.mock.callCount(), before + 2);
  }

  trackDetail = publicTrack;
  for (const change of [{ access: { stream: false } }, { is_stream_gated: true }, { stream_conditions: { purchase: true } }]) {
    permission = { ...accessInfo, ...change };
    await assert.rejects(resolvePlayback(legacyTrack), { code: 'permission_denied' });
  }
});

test('distinguishes unavailable track IDs from transport failures', async ({ mock }) => {
  const unavailableStatuses = [400, 401, 403, 404, 410, 451];
  let status;
  mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url).pathname;
    if (path.endsWith('/Unavailable')) return new Response(null, { status });
    if (path.endsWith('/access-info')) return new Response(null, { status: 403 });
    if (path.endsWith('/A120')) return data(publicTrack);
    throw new TypeError('Network request failed');
  });
  for (const unavailableStatus of unavailableStatuses) {
    status = unavailableStatus;
    await assert.rejects(resolvePlayback({ id: 'audius:Unavailable' }), { code: 'permission_denied' });
  }
  await assert.rejects(resolvePlayback({ id: trackId }), { code: 'permission_denied' });
  await assert.rejects(resolvePlayback({ id: 'audius:Disconnected' }), { code: 'network' });
});

test('provider timeout cancels a stalled request and reports a recoverable network failure', async ({ mock }) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const signals = [];
  const fetch = mock.method(globalThis, 'fetch', async (url, { signal }) => {
    signals.push(signal);
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')), { once: true });
    });
  });
  const playback = resolvePlayback({ id: 'audius:Timeout' });
  assert.equal(signals.length, 2);
  assert.ok(signals.every(signal => !signal.aborted));
  mock.timers.tick(12_000);
  await assert.rejects(playback, { code: 'network' });
  assert.ok(signals.every(signal => signal.aborted));
  assert.equal(fetch.mock.callCount(), 2);
});

test('Audius checks access alongside details and uses only the signed full recording', async ({ mock }) => {
  const id = 'audius:Direct123';
  const cid = 'full-recording';
  const uri = `https://audio.example/tracks/cidstream/${cid}?signature=public`;
  const responses = new Map();
  const fetch = mock.method(globalThis, 'fetch', url =>
    new Promise(resolve => responses.set(new URL(url).pathname, resolve)));
  const request = resolvePlayback({ id });
  assert.equal(fetch.mock.callCount(), 2);
  responses.get('/v1/tracks/Direct123/access-info')(data(accessInfo));
  responses.get('/v1/tracks/Direct123')(data({
    ...publicTrack, id: 'Direct123', track_cid: cid, preview_cid: 'excerpt', stream: { url: uri },
  }));
  const fallbackUri = 'https://api.audius.co/v1/tracks/Direct123/stream?app_name=FolioFM';
  assert.deepEqual(await request, { uri, fallbackUri });

  const second = resolvePlayback({ id });
  responses.get('/v1/tracks/Direct123')(data({
    ...publicTrack, id: 'Direct123', track_cid: cid, preview_cid: 'excerpt',
    stream: { url: 'https://audio.example/tracks/cidstream/excerpt?signature=public' },
  }));
  responses.get('/v1/tracks/Direct123/access-info')(data(accessInfo));
  assert.deepEqual(await second, { uri: fallbackUri });
});

test('a prepared upcoming track still requires current streaming permission', async ({ mock }) => {
  const track = { id: 'audius:Prepared' };
  const fetch = mock.method(globalThis, 'fetch', async url => new URL(url).pathname.endsWith('/access-info')
    ? data({ ...accessInfo, access: { stream: false } }) : data({ ...publicTrack, id: 'Prepared' }));
  await audiusProvider.preparePlayback(track);
  assert.equal(fetch.mock.callCount(), 1);
  await assert.rejects(resolvePlayback(track), { code: 'permission_denied' });
  assert.equal(fetch.mock.callCount(), 2);
  assert.match(fetch.mock.calls[1].arguments[0], /access-info/);
});

test('one consumer can cancel a shared metadata request while another uses the result', async ({ mock }) => {
  let respond;
  const pending = new Promise(resolve => { respond = resolve; });
  const fetch = mock.method(globalThis, 'fetch', async () => pending);
  const controller = new AbortController();
  const first = audiusProvider.searchTracks('shared metadata search', controller.signal);
  const second = audiusProvider.searchTracks('shared metadata search');
  controller.abort();
  await assert.rejects(first, { name: 'AbortError' });
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, false);
  respond(data([publicTrack]));
  assert.equal((await second).tracks[0].id, trackId);
  await audiusProvider.searchTracks('shared metadata search');
  assert.equal(fetch.mock.callCount(), 1);
});

test('can read public album details and preserves album tracks', async ({ mock }) => {
  const artwork = 'https://art.example/album.jpg';
  const album = { id: 'Album123', playlist_name: 'Album', is_album: true, track_count: 2, user: publicTrack.user,
    artwork: { '480x480': artwork } };
  mock.method(globalThis, 'fetch', async url => data(new URL(url).pathname.endsWith('/Album123')
    ? [{ ...album, tracks: [publicTrack, { ...publicTrack, id: 'NoOwnCover', artwork: null }] }]
    : [{ ...album, id: 'Private123', is_private: true }]));
  assert.equal((await audiusProvider.getCollection('Album123')).kind, 'album');
  const { tracks } = await audiusProvider.collectionTracks('Album123');
  assert.equal(tracks[0].id, trackId);
  assert.equal(tracks[0].artworkUrl, 'https://art.example/track.jpg');
  assert.equal(tracks[1].artworkUrl, artwork);
  assert.equal(await audiusProvider.getCollection('Private123'), null);
});

test('local playback resolves managed files and bundled audio and rejects arbitrary sources', async () => {
  assert.equal(await resolvePlayback({ id: 'demo', source: 2 }), 2);
  assert.deepEqual(await resolvePlayback({ id: 'file', filename: 'listening.mp3', source: { uri: 'file:///old/location' } }),
    { uri: 'file:///documents/music/listening.mp3' });
  await assert.rejects(resolvePlayback({ id: 'file', filename: '../listening.mp3' }), { code: 'missing_source' });
  await assert.rejects(resolvePlayback({ id: 'file', source: { uri: 'https://external.example/audio.mp3' } }), { code: 'missing_source' });
  assert.equal((await browseMusic({ providerId: 'local', query: 'DÉMO', tracks: [{ id: 'test', title: 'Démo' }] })).tracks[0].id, 'test');
});

test('provider registration supports future licensed catalogs with the same search API', async () => {
  const unregister = registerMusicProvider({
    id: 'licensed', resolvePlayback: () => 'https://licensed.example/stream', searchTracks: query => ({ tracks: [{ title: query }] }),
  });
  try {
    assert.equal(getMusicProviderById().id, 'audius');
    const providers = listMusicProviders().map(item => item.id);
    for (const id of ['youtube', 'audius', 'radio', 'licensed', 'local']) assert.ok(providers.includes(id));
    // Retired catalogs: their saved songs stay as unavailable references.
    for (const id of ['archive', 'fma', 'commons', 'jamendo', 'itunes']) assert.equal(getMusicProviderById(id), null);
    assert.equal((await browseMusic({ providerId: 'licensed', query: 'future track' })).tracks[0].title, 'future track');
    assert.equal(await resolvePlayback({ id: 'future', providerId: 'licensed' }), 'https://licensed.example/stream');
    for (const provider of [audiusProvider, localMusicProvider]) {
      assert.equal(provider.capabilities.playback, true);
      assert.equal(provider.capabilities.backgroundPlayback, true);
      assert.equal(provider.capabilities.downloads, false);
    }
  } finally {
    unregister();
  }
  await assert.rejects(resolvePlayback({ id: 'future', providerId: 'licensed' }), { code: 'unsupported_provider' });
});

test('local search matches tokens across fields regardless of accents or spacing', async () => {
  const first = { id: 'uno', title: 'Café de otoño', artist: 'Lúcia' };
  const second = { id: 'dos', title: 'Café de otoño', genre: 'Jazz' };
  const third = { id: 'tres', title: 'Transmisión', artist: 'Lúcia', providerId: 'audius' };
  const tracks = [first, second, third];
  assert.deepEqual((await browseMusic({ providerId: 'local', query: ' LUCIA   otono ', tracks })).tracks, [first]);
  assert.deepEqual((await browseMusic({ providerId: 'local', query: 'jazz cafe', tracks })).tracks, [second]);
  assert.deepEqual((await browseMusic({ providerId: 'local', query: '   ', tracks })).tracks, [first, second]);
});

test('MusicBrainz looks up uniquely matched recordings across catalogs with or without an ISRC', async ({ mock }) => {
  const environment = process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT;
  const native = registerHooks({ resolve: resolveNativeModule });
  let now = Date.now();
  mock.method(Date, 'now', () => now);
  const track = { id: trackId, providerId: 'audius', title: 'Song', artist: 'Artist', duration: 123, isrc: 'USAAA1212345' };
  const id = '00000001-0002-0003-0004-000000000005';
  let result = [{ id, title: track.title, length: 123050, isrcs: [track.isrc], 'artist-credit': [{ name: track.artist }],
    'first-release-date': '2021-01-10' }];
  const fetch = mock.method(globalThis, 'fetch', async () => Response.json({ count: result.length, recordings: result }));
  try {
    // No API key or contact is required: the request identifies the app by its bundle identifier.
    delete process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT;
    const { lookupMusicBrainz } = await import('../src/catalog/providers/musicBrainz.js?default');
    const metadata = { musicBrainzId: id, firstReleaseYear: 2021, isrc: track.isrc };
    assert.deepEqual(await lookupMusicBrainz(track), metadata);
    assert.equal(fetch.mock.calls[0].arguments[1].headers['User-Agent'], 'Ondarco/1.0.0 ( fm.folio.listener )');
    assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get('query'), `isrc:${track.isrc}`);
    assert.equal((await lookupMusicBrainz(track)).musicBrainzId, id);
    assert.equal(fetch.mock.callCount(), 1);

    // A configured contact is added to the User-Agent, as MusicBrainz recommends.
    process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT = 'maintainer@example.test';
    now += 1200;
    assert.deepEqual(await lookupMusicBrainz({ ...track, id: 'jamendo:123', providerId: 'jamendo', isrc: undefined }), metadata);
    assert.equal(new URL(fetch.mock.calls[1].arguments[0]).searchParams.get('query'), 'recording:"song" AND artist:"artist"');
    assert.equal(fetch.mock.calls[1].arguments[1].headers['User-Agent'], 'Ondarco/1.0.0 ( maintainer@example.test )');

    const [recording] = result;
    for (const [title, variants] of [
      ['Song live', [recording]],
      ['Different artist', [{ ...recording, title: 'Different artist', 'artist-credit': [{ name: 'Wrong' }] }]],
      ['Different duration', [{ ...recording, title: 'Different duration', length: 140001 }]],
      ['Ambiguous', [{ ...recording, title: 'Ambiguous' }, { ...recording, title: 'Ambiguous', id: 'ffffffff-0002-0003-0004-000000000005' }]],
    ]) {
      now += 1200;
      result = variants;
      const input = { ...track, title };
      assert.equal(await lookupMusicBrainz(input), null);
    }
  } finally {
    native.deregister();
    if (environment === undefined) delete process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT;
    else process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT = environment;
  }
});
