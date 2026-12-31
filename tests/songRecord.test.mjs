import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, test } from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'react-native') return { url: "data:text/javascript,export const Platform = { OS: 'ios' };", shortCircuit: true };
    if (/^(?:\.\.\/)+package\.json$/.test(specifier)) return { url: 'data:text/javascript,export const version = "1.0.0";', shortCircuit: true };
    return next(specifier, context);
  },
});
const { lookupMusicBrainz, pickRecording, songIdentity } = await import('../src/catalog/providers/musicBrainz.js');
const { deezerFacts } = await import('../src/catalog/providers/deezer.js');
const { clearDeezerCache } = await import('../src/services/deezerService.js');
const { resetMusicBrainzForTests } = await import('../src/services/musicBrainzService.js');
const { creditParts, personLabel, recordingCredits } = await import('../src/services/recordingCredits.js');
hooks.deregister();

const mbid = number => `00000001-0002-4003-8004-${String(number).padStart(12, '0')}`;
const by = (...names) => names.map((name, index) => ({ name, joinphrase: index < names.length - 1 ? ' & ' : '', artist: { name } }));
const song = { id: 'youtube:abc', providerId: 'youtube', title: 'Karma Police', artist: 'Radiohead', duration: 264 };

afterEach(() => { resetMusicBrainzForTests(); clearDeezerCache(); });

/** Answers each address with what `answers` says for it, and writes down what was asked. */
function network(mock, answers) {
  const asked = [];
  mock.method(globalThis, 'fetch', async (address, options) => {
    const url = new URL(address);
    asked.push({ path: url.pathname.replace('/ws/2/', ''), query: url.searchParams.get('query'), agent: options?.headers?.['User-Agent'] });
    const answer = Object.entries(answers).find(([part]) => address.includes(part))?.[1];
    return answer ? Response.json(answer) : Response.json({ error: 'Not Found' }, { status: 404 });
  });
  return asked;
}

test('a song is told by its name, its first artist and its length, or by the code of its recording', () => {
  assert.deepEqual(songIdentity({ ...song, title: 'Karma Police (Official Audio)', artist: 'Radiohead & Someone' }),
    { isrc: null, title: 'Karma Police', artist: 'Radiohead', durationMs: 264_000, version: false });
  assert.equal(songIdentity({ ...song, duration: 0, isrc: 'GB-AYE-97-01368' }).isrc, 'GBAYE9701368');
  assert.equal(songIdentity({ ...song, title: 'Karma Police (Live)' }).version, true);
  for (const track of [null, { ...song, duration: 0 }, { ...song, artist: 'Tu música' }, { ...song, title: '' }, { ...song, live: true }, { ...song, kind: 'station' }, { ...song, metadataPending: true }]) {
    assert.equal(songIdentity(track), null);
  }
});

test('of the many recordings of a well-known song, the one of its record is chosen, with the first year it came out', () => {
  const identity = songIdentity(song);
  const recording = (number, properties) => ({ id: mbid(number), title: 'Karma Police', length: 264_000, 'artist-credit': by('Radiohead'), releases: [{}], ...properties });
  const found = pickRecording([
    recording(1, { length: 263_000, 'first-release-date': '2010-11-22' }),
    recording(2, { disambiguation: 'live, 2009-08-30: Reading Festival', 'first-release-date': '1995' }),
    recording(3, { length: 262_133, 'first-release-date': '1997-05-21', isrcs: ['GBAYE9701368'], releases: Array.from({ length: 154 }, () => ({})) }),
    recording(4, { 'artist-credit': by('Easy Star All-Stars'), 'first-release-date': '1990' }),
    recording(5, { length: 290_000, 'first-release-date': '1991' }),
    recording(6, { video: true, 'first-release-date': '1992' }),
  ], identity);
  assert.deepEqual(found, { mbid: mbid(3), firstReleaseYear: 1997, isrc: 'GBAYE9701368' });
  assert.equal(pickRecording([recording(2, { disambiguation: 'live' })], identity), null, 'another performance never stands in');
  assert.equal(pickRecording(undefined, identity), null);
});

test('with the code of the recording it is asked for directly, and its record says who made it', async ({ mock }) => {
  const asked = network(mock, {
    'isrc/GBAYE9701368': { isrc: 'GBAYE9701368', recordings: [{ id: mbid(3), title: 'Karma police', length: 262_133, 'first-release-date': '1997-05-21', 'artist-credit': by('Radiohead') }] },
    ['recording/' + mbid(3)]: { id: mbid(3), title: 'Karma Police', 'artist-credit': by('Radiohead'), 'first-release-date': '1997-05-21', relations: [{ type: 'producer', artist: { name: 'Nigel Godrich' } }] },
  });
  const record = await lookupMusicBrainz(song, undefined, { isrc: 'GBAYE9701368' });
  assert.deepEqual(record, { mbid: mbid(3), firstReleaseYear: 1997, isrc: 'GBAYE9701368', credits: [{ role: 'Producción', people: [{ name: 'Nigel Godrich' }] }] });
  assert.deepEqual(asked.map(({ path }) => path), ['isrc/GBAYE9701368', 'recording/' + mbid(3)]);
  assert.equal(asked[0].agent, 'Ondarco/1.0.0 ( fm.folio.listener )');
});

test('without the code it is searched for by its title, its artist and its length', async ({ mock }) => {
  const recording = { id: mbid(7), title: 'Song', length: 123_050, 'artist-credit': by('Artist'), 'first-release-date': '2021-01-10', isrcs: ['USAAA1212345'] };
  const asked = network(mock, { 'recording?': { count: 283, recordings: [recording] }, ['recording/' + mbid(7)]: recording });
  const track = { id: 'audius:1', providerId: 'audius', title: 'Song', artist: 'Artist', duration: 123 };
  // More were found than given: the one looked for is among them all the same.
  assert.equal((await lookupMusicBrainz(track)).firstReleaseYear, 2021);
  assert.equal(asked[0].query, 'recording:"Song" AND artist:"Artist" AND dur:[120000 TO 126000] AND video:false');
  // Of a remix the title says nothing about which one it is.
  assert.equal(await lookupMusicBrainz({ ...track, title: 'Song (Remix)' }), null);
  assert.equal(asked.length, 2);
});

test('a contact, when there is one, goes in what the app says it is', async ({ mock }) => {
  const before = process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT;
  process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT = 'maintainer@example.test';
  try {
    const asked = network(mock, {});
    assert.equal(await lookupMusicBrainz({ ...song, title: 'Song (Live)', isrc: 'USAAA1212345' }), null);
    assert.equal(asked[0].agent, 'Ondarco/1.0.0 ( maintainer@example.test )');
  } finally {
    if (before === undefined) delete process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT;
    else process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT = before;
  }
});

test('the credits are gathered by what each one did, with what they play in Spanish', () => {
  const artist = name => ({ artist: { name } });
  const credits = recordingCredits({ relations: [
    { type: 'instrument', attributes: ['guitar'], ...artist('Jonny Greenwood') }, { type: 'instrument', attributes: ['piano'], ...artist('Jonny Greenwood') },
    { type: 'instrument', attributes: ['theremin'], ...artist('Ed O’Brien') }, { type: 'vocal', attributes: ['background vocals'], ...artist('Ed O’Brien') },
    { type: 'vocal', attributes: [], ...artist('Thom Yorke') }, { type: 'producer', ...artist('Nigel Godrich') }, { type: 'phonographic copyright', ...artist('A label') },
    { type: 'performance', work: { title: 'Airbag', relations: [{ type: 'writer', ...artist('Thom Yorke') }, { type: 'writer', ...artist('Thom Yorke') }] } },
    null, { type: 'producer' },
  ] });
  assert.deepEqual(credits.map(({ role, people }) => [role, people.map(personLabel).join(', ')]), [
    ['Voz', 'Thom Yorke, Ed O’Brien (coros)'], ['Músicos', 'Jonny Greenwood (guitarra, piano), Ed O’Brien'], ['Autoría', 'Thom Yorke'], ['Producción', 'Nigel Godrich'],
  ]);
  assert.deepEqual(recordingCredits({}), []);
});

test('who made a song is in sight, and who recorded it is asked for', () => {
  const by = (...roles) => roles.map(role => ({ role, people: [{ name: 'Someone' }] }));
  const roles = ({ front, rest }) => [front, rest].map(credits => credits.map(({ role }) => role));
  assert.deepEqual(roles(creditParts(by('Voz', 'Músicos', 'Autoría', 'Arreglos', 'Producción', 'Mezcla', 'Masterización'))), [['Voz', 'Músicos', 'Autoría', 'Producción'], ['Arreglos', 'Mezcla', 'Masterización']]);
  assert.deepEqual(roles(creditParts(by('Mezcla', 'Masterización'))), [['Mezcla', 'Masterización'], []], 'the only ones there are');
  assert.deepEqual(creditParts([]), { front: [], rest: [] });
});

test('the facts of a record come from the same recording, or from none', async ({ mock }) => {
  const track = { id: 9, title: 'Karma Police', duration: 264, isrc: 'GBAYE9701368', release_date: '1997-05-28', bpm: 150.89, artist: { id: 399, name: 'Radiohead' }, album: { id: 14, title: 'OK Computer' } };
  const asked = network(mock, {
    'search/track': { data: [{ ...track, id: 8, title: 'Karma Police (Live)' }, track] }, 'track/isrc': track, 'track/9': track,
    'album/14': { id: 14, title: 'OK Computer', label: 'XL Recordings', release_date: '1997-06-17', genres: { data: [{ name: 'Alternativo' }] } },
  });
  const facts = { isrc: 'GBAYE9701368', album: 'OK Computer', releaseDate: '1997-05-28', label: 'XL Recordings', genres: ['Alternativo'], tempo: 151 };
  assert.deepEqual(await deezerFacts(song), facts);
  assert.deepEqual(asked.map(({ path }) => path), ['/search/track', '/track/9', '/album/14']);
  assert.deepEqual(await deezerFacts({ ...song, isrc: 'GBAYE9701368' }), facts);
  assert.equal(asked[3].path, '/track/isrc:GBAYE9701368');
  // On another record than the one it was asked for, nothing is said of that one.
  assert.deepEqual(await deezerFacts({ ...song, album: 'The Best Of' }), { isrc: facts.isrc, genres: facts.genres, tempo: facts.tempo });
  assert.deepEqual(await deezerFacts({ ...song, album: 'OK Computer (Collector’s Edition)' }), facts);
  // Another cut has another code, and another day.
  assert.equal(await deezerFacts({ ...song, duration: 271 }), null);
});
