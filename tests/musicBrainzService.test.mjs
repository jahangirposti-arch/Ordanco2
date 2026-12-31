import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../../package.json') return { url: 'data:text/javascript,export const version = "1.0.0";', shortCircuit: true };
    return next(specifier, context);
  },
});
const service = await import('../src/services/musicBrainzService.js');
hooks.deregister();
const { isSameRecording } = await import('../src/services/recordingMatch.js');
const { forgetSourceHealth, sourceState } = await import('../src/services/sourceHealth.js');

const recordingId = '0dc5cad9-1640-477b-88f2-fc536ddc379e';
const artistId = '8292bf44-2dd1-4bad-8019-276ec38f28e7';
const groupId = 'f16b696b-157d-4a4e-84db-09e1b1878c16';
const rawRecording = {
  id: recordingId, title: 'Dream Culture', length: 214000, 'first-release-date': '2014-12-24', score: 100,
  'artist-credit': [{ name: 'Kevin MacLeod', joinphrase: '', artist: { id: artistId, name: 'Kevin MacLeod' } }],
  isrcs: ['USUAN1300046'],
  releases: [{ id: 'b35219b6-563d-452f-8ca6-ee2978e7b0a8', title: 'Calming', status: 'Official', 'release-group': { id: groupId, 'primary-type': 'Album' } }],
};

function json(data, status = 200) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => data });
}

test('the contact is optional and must be a public e-mail or HTTPS address', () => {
  assert.equal(service.contactAddress('maintainer@example.test'), 'maintainer@example.test');
  assert.equal(service.contactAddress('https://example.test/contact'), 'https://example.test/contact');
  assert.equal(service.contactAddress('http://example.test'), null);
  assert.equal(service.contactAddress('a (b)'), null);
  assert.equal(service.contactAddress(''), null);
  assert.equal(service.isMusicBrainzConfigured(), true);
});

test('results keep their MBIDs, credits, durations, release data and Cover Art Archive images', () => {
  const recording = service.normalizeRecording(rawRecording);
  assert.equal(recording.id, `musicbrainz:recording:${recordingId}`);
  assert.equal(recording.mbid, recordingId);
  assert.equal(recording.artist, 'Kevin MacLeod');
  assert.equal(recording.artistId, artistId);
  assert.equal(recording.duration, 214);
  assert.equal(recording.releaseYear, 2014);
  assert.equal(recording.album, 'Calming');
  assert.equal(recording.isrc, 'USUAN1300046');
  assert.equal(recording.thumbnailUrl, `https://coverartarchive.org/release-group/${groupId}/front-250`);
  assert.deepEqual(recording.artworkLargeUrls.slice(0, 2), [
    `https://coverartarchive.org/release-group/${groupId}/front-1200`,
    `https://coverartarchive.org/release/${rawRecording.releases[0].id}/front-1200`,
  ]);
  assert.equal(service.normalizeRecording({ ...rawRecording, id: 'not-an-mbid' }), null);

  const album = service.normalizeReleaseGroup({ id: groupId, title: 'Calming', 'primary-type': 'Album', 'first-release-date': '2014-12-24',
    'artist-credit': rawRecording['artist-credit'] });
  assert.equal(album.typeLabel, 'Álbum');
  assert.equal(album.releaseDate, '2014-12-24');
  assert.equal(album.artworkUrl, `https://coverartarchive.org/release-group/${groupId}/front-500`);

  const artist = service.normalizeArtist({ id: artistId, name: 'Kevin MacLeod', type: 'Person', country: 'US', disambiguation: 'composer',
    'life-span': { begin: '1972' }, genres: [{ name: 'ambient', count: 1 }, { name: 'jazz', count: 3 }] });
  assert.deepEqual([artist.type, artist.country, artist.disambiguation, artist.begin], ['Person', 'US', 'composer', '1972']);
  assert.deepEqual(artist.genres, ['jazz', 'ambient']);
  assert.equal(service.creditName([{ name: 'A', joinphrase: ' feat. ' }, { name: 'B' }]), 'A feat. B');
});

test('requests share one queue: one per second, identical ones once, cached afterwards', async () => {
  service.resetMusicBrainzForTests();
  const calls = [];
  const fetchImpl = url => { calls.push({ url, at: Date.now() }); return json({ artists: [] }); };
  const [first, again] = await Promise.all([
    service.musicBrainzRequest('artist', { query: 'kevin' }, { fetchImpl }),
    service.musicBrainzRequest('artist', { query: 'kevin' }, { fetchImpl }),
  ]);
  assert.equal(first, again);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, 'https://musicbrainz.org/ws/2/artist');
  assert.equal(url.searchParams.get('fmt'), 'json');

  await service.musicBrainzRequest('artist', { query: 'kevin' }, { fetchImpl });
  assert.equal(calls.length, 1);
  await service.musicBrainzRequest('artist', { query: 'macleod' }, { fetchImpl });
  assert.equal(calls.length, 2);
  assert.ok(calls[1].at - calls[0].at >= 1050, 'the second request waits for its one-second slot');
});

/** Lets time go by, a little at a time, and what was waiting for it happen. */
async function pass(mock, ms) {
  for (let gone = 0; gone < ms; gone += 50) {
    mock.timers.tick(50);
    for (let turn = 0; turn < 4; turn++) await new Promise(resolve => setImmediate(resolve));
  }
}
const full = (rest = '1') => new Response('{"error":"busy"}', { status: 503, headers: { 'Retry-After': rest } });

/** A service that answers what it is told, with a clock that is moved by hand. */
function opened(mock, answer) {
  service.resetMusicBrainzForTests();
  forgetSourceHealth();
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const calls = [];
  const fetchImpl = async url => {
    calls.push({ name: new URL(url).searchParams.get('query'), at: Date.now() });
    return answer(calls.length, calls.at(-1).name);
  };
  return { calls, ask: (query, options) => service.musicBrainzRequest('artist', { query }, { fetchImpl, ...options }) };
}

test('a full service is asked again at the pace it says, never twice in a second, until it answers', async ({ mock }) => {
  const { calls, ask } = opened(mock, turn => (turn < 4 ? full(turn === 2 ? '3' : '1') : Response.json({ artists: ['yes'] })));
  const answer = ask('kevin');
  await pass(mock, 8000);
  assert.deepEqual(await answer, { artists: ['yes'] });
  assert.equal(calls.length, 4);
  const gaps = calls.slice(1).map((call, index) => call.at - calls[index].at);
  assert.ok(gaps.every(gap => gap >= 1050), 'a second between one and the next: ' + gaps);
  assert.ok(gaps[1] >= 3000, 'and three when it asks for three: ' + gaps);
  // It did answer: being turned away and coming back is how it works, not a failure of it.
  assert.equal(sourceState('musicbrainz').state, 'works');
});

test('what is turned away goes behind the others', async ({ mock }) => {
  const { calls, ask } = opened(mock, turn => (turn === 1 ? full() : Response.json({ turn })));
  const [first, second] = [ask('first'), ask('second')];
  await pass(mock, 5000);
  assert.deepEqual([await first, await second], [{ turn: 3 }, { turn: 2 }]);
  assert.deepEqual(calls.map(call => call.name), ['first', 'second', 'first']);
});

test('patience has an end, which is told, and it is not taken from what is asked later', async ({ mock }) => {
  let open = false;
  const { calls, ask } = opened(mock, () => (open ? Response.json({ open }) : full()));
  const told = assert.rejects(ask('kevin'), error => service.isBusy(error) && /demasiadas consultas/.test(error.message));
  await pass(mock, 25_000);
  await told;
  assert.ok(calls.length > 12 && calls.length < 20, 'once a second for twenty seconds: ' + calls.length);
  assert.equal(sourceState('musicbrainz').state, 'busy');
  open = true;
  const later = ask('macleod');
  await pass(mock, 2000);
  assert.deepEqual(await later, { open: true });
});

test('a long rest is respected: nobody asks before it is over, and who cannot wait that long is told at once', async ({ mock }) => {
  const { calls, ask } = opened(mock, turn => (turn === 1 ? full('60') : Response.json({ turn })));
  const [first, second] = [assert.rejects(ask('first'), service.isBusy), assert.rejects(ask('second'), service.isBusy)];
  await pass(mock, 500);
  await Promise.all([first, second]);
  assert.equal(calls.length, 1);
  await pass(mock, 60_000);
  const third = ask('third');
  await pass(mock, 100);
  assert.deepEqual(await third, { turn: 2 });
});

test('a question goes on while somebody waits for it, and is dropped when nobody does', async ({ mock }) => {
  const { calls, ask } = opened(mock, turn => (turn < 3 ? full() : Response.json({ turn })));
  const [one, two] = [new AbortController(), new AbortController()];
  const [first, second] = [assert.rejects(ask('kevin', { signal: one.signal }), { name: 'AbortError' }), ask('kevin', { signal: two.signal })];
  await pass(mock, 1500);
  one.abort();
  await first;
  await pass(mock, 2500);
  assert.deepEqual(await second, { turn: 3 });
  assert.equal(calls.length, 3);

  const nobody = new AbortController();
  service.resetMusicBrainzForTests();
  const left = assert.rejects(ask('other', { signal: nobody.signal }), { name: 'AbortError' });
  nobody.abort();
  await left;
  const asked = calls.length;
  await pass(mock, 4000);
  assert.ok(calls.length - asked <= 1, 'it is not asked again for nobody');
  assert.equal(sourceState('musicbrainz').state, 'works', 'and nothing is said of the service for it');
});

test('an album lists the tracks of its earliest official release', async () => {
  service.resetMusicBrainzForTests();
  const releaseId = '11111111-2222-4333-8444-555555555555';
  const fetchImpl = url => url.includes('/release-group/')
    ? json({ id: groupId, title: 'Calming', 'primary-type': 'Album', 'artist-credit': rawRecording['artist-credit'],
      releases: [{ id: '99999999-2222-4333-8444-555555555555', status: 'Bootleg', date: '2010' }, { id: releaseId, status: 'Official', date: '2014-12-24' }] })
    : json({ media: [{ tracks: [{ title: 'Dream Culture', length: 214000, recording: { id: recordingId, title: 'Dream Culture', isrcs: ['USUAN1300046'] },
      'artist-credit': rawRecording['artist-credit'] }] }] });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const album = await service.getReleaseGroup(groupId);
    assert.equal(album.releaseId, releaseId);
    assert.equal(album.tracks.length, 1);
    assert.equal(album.tracks[0].artworkLargeUrls[1], `https://coverartarchive.org/release/${releaseId}/front-1200`);
    assert.deepEqual([album.tracks[0].title, album.tracks[0].duration, album.tracks[0].position], ['Dream Culture', 214, 1]);
    // The track carries its ISRC, so it matches the bundled recording exactly.
    assert.equal(isSameRecording(album.tracks[0], { id: 'cc-dream-culture', title: 'Dream Culture', artist: 'Kevin MacLeod', isrc: 'USUAN1300046' }), true);
  } finally {
    globalThis.fetch = originalFetch;
    service.resetMusicBrainzForTests();
  }
});

test('a MusicBrainz recording only plays from a source that is the same recording', () => {
  const recording = service.normalizeRecording(rawRecording);
  const bundled = { id: 'cc-dream-culture', title: 'Dream Culture', artist: 'Kevin MacLeod', isrc: 'USUAN1300046' };
  assert.equal(isSameRecording(recording, bundled), true, 'matching ISRCs identify the recording');
  assert.equal(isSameRecording(recording, { ...bundled, isrc: 'USUAN9999999' }), false, 'a different ISRC is a different recording');
  const catalog = { id: 'audius:x', title: 'Dream Culture', artist: 'Kevin MacLeod', duration: 213 };
  assert.equal(isSameRecording(recording, catalog), true);
  assert.equal(isSameRecording(recording, { ...catalog, artist: 'KYY' }), false, 'a re-upload by someone else is rejected');
  assert.equal(isSameRecording(recording, { ...catalog, title: 'Dream Culture (Remix)' }), false);
  assert.equal(isSameRecording(recording, { ...catalog, duration: 240 }), false);
  assert.equal(isSameRecording(recording, { ...catalog, duration: undefined }), false, 'an unknown length is not enough');
  assert.equal(isSameRecording(recording, { ...catalog, live: true }), false);
});

test('a request that never answers times out and the queue keeps moving', async () => {
  service.resetMusicBrainzForTests();
  const stalled = () => new Promise(() => {});
  await assert.rejects(service.musicBrainzRequest('artist', { query: 'stalled' }, { fetchImpl: stalled, timeoutMs: 50 }), error => error.name === 'AbortError');
  const next = await service.musicBrainzRequest('artist', { query: 'next' }, { fetchImpl: () => json({ artists: [] }), timeoutMs: 50 });
  assert.deepEqual(next, { artists: [] });
  service.resetMusicBrainzForTests();
});

test('the same search is not asked twice in ten minutes', async ({ mock }) => {
  service.resetMusicBrainzForTests();
  const fetch = mock.method(globalThis, 'fetch', () => json({ recordings: [rawRecording] }));
  const first = await service.searchRecordings('Dream Culture');
  assert.equal(first.tracks.length, 1);
  assert.deepEqual(await service.searchRecordings('Dream Culture'), first);
  assert.equal(fetch.mock.callCount(), 1);
  service.resetMusicBrainzForTests();
});

test('the releases of a prolific artist are read page after page, without bootlegs', async () => {
  service.resetMusicBrainzForTests();
  const artist = '0383dadf-2a4e-4d10-a46a-e9e041da8eb3';
  const asked = [];
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    const { searchParams } = new URL(url);
    asked.push(searchParams.get('offset'));
    assert.equal(searchParams.get('release-group-status'), 'website-default');
    const page = Number(searchParams.get('offset') ?? 0) / 100;
    return Response.json({ 'release-group-count': 130, 'release-groups': Array.from({ length: page ? 30 : 100 }, (_, n) => ({
      id: `${String(page)}${String(n).padStart(7, '0')}-2222-4333-8444-555555555555`, title: 'Disco ' + n, 'primary-type': 'Album', 'secondary-types': ['Live'] })) });
  };
  try {
    const groups = await service.getArtistReleaseGroups(artist);
    assert.equal(groups.length, 130);
    assert.deepEqual(asked, [null, '100']);
    assert.equal(groups[0].typeLabel, 'Álbum · En directo');
  } finally {
    globalThis.fetch = original;
    service.resetMusicBrainzForTests();
  }
});
