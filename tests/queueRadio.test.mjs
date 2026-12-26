import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { songKey } from '../src/library/songKey.js';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../../package.json') return { url: 'data:text/javascript,export const version = "1.0.0";', shortCircuit: true };
    return next(specifier, context);
  },
});
const deezer = await import('../src/services/deezerService.js');
const { buildRadio, composeRadio, findRecording, pickRecording } = await import('../src/library/radio.js');
hooks.deregister();

const mbid = index => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const song = (index, title, artist, extra = {}) => ({ deezerId: index, title, artist, primaryArtist: artist, duration: 200, covers: [], ...extra });
const recording = (index, title, artist, extra = {}) => ({
  id: `musicbrainz:recording:${mbid(index)}`, mbid: mbid(index), kind: 'mb-recording', title, artist, primaryArtist: artist,
  duration: 200, releaseGroupId: mbid(900 + index), artworkUrls: ['https://coverartarchive.org/x'], ...extra,
});
const noRandom = () => 0;

test('a Deezer song keeps its short title, version, full credit, length and covers', () => {
  const track = deezer.normalizeDeezerTrack({
    id: 3135556, title: 'Red Eyes (Remastered)', title_short: 'Red Eyes', title_version: '(Remastered)', duration: 162,
    artist: { id: 4429104, name: 'Karan Aujla' }, contributors: [{ name: 'Karan Aujla' }, { name: 'Gurlez Akhtar' }],
    album: { title: 'Making Memories', cover_big: 'https://e-cdns-images.dzcdn.net/big.jpg', cover_medium: 'https://e-cdns-images.dzcdn.net/medium.jpg' },
  });
  assert.deepEqual(track, {
    deezerId: 3135556, deezerArtistId: 4429104, title: 'Red Eyes', fullTitle: 'Red Eyes (Remastered)', version: 'Remastered',
    artist: 'Karan Aujla & Gurlez Akhtar', primaryArtist: 'Karan Aujla', duration: 162, album: 'Making Memories',
    covers: ['https://e-cdns-images.dzcdn.net/big.jpg', 'https://e-cdns-images.dzcdn.net/medium.jpg'],
  });
  assert.equal(deezer.normalizeDeezerTrack({ id: 'x', title: 'y', artist: { name: 'z' } }), null);
});

test('Deezer answers are shared and cached, and its in-body errors are reported', async () => {
  deezer.clearDeezerCache();
  const requests = [];
  const fetchImpl = async url => {
    requests.push(url);
    if (url.includes('/related')) return Response.json({ data: [{ id: 2, name: 'Keane', nb_fan: 10 }, { id: 892, name: 'Coldplay' }] });
    if (url.includes('search/artist')) return Response.json({ error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } });
    return Response.json({ data: [{ id: 1, title: 'Yellow', title_short: 'Yellow', duration: 266, artist: { id: 892, name: 'Coldplay' }, album: {} }] });
  };
  const [first, second] = await Promise.all([deezer.getDeezerTopTracks(892, { fetchImpl }), deezer.getDeezerTopTracks(892, { fetchImpl })]);
  assert.deepEqual(first, second);
  assert.equal(first[0].title, 'Yellow');
  assert.deepEqual((await deezer.getDeezerRelatedArtists(892, { fetchImpl })).map(artist => artist.name), ['Keane']);
  assert.deepEqual(requests, ['https://api.deezer.com/artist/892/top?limit=25', 'https://api.deezer.com/artist/892/related?limit=10']);
  await assert.rejects(deezer.searchDeezerArtists('Coldplay', { fetchImpl }), /limitando/);
});

test('the radio alternates the artist playing with related artists, without versions, repeats or songs already heard', () => {
  const seed = [
    song(1, 'Viva la Vida', 'Coldplay'), song(2, 'Yellow', 'Coldplay'), song(3, 'Yellow', 'Coldplay', { fullTitle: 'Yellow (Live in Buenos Aires)' }),
    song(4, 'Fix You', 'Coldplay'), song(5, 'Yellow (2000 remaster)', 'Coldplay'), song(6, 'Clocks', 'Coldplay'),
  ];
  const similar = [
    { artist: { name: 'Keane' }, tracks: [song(10, 'Somewhere Only We Know', 'Keane'), song(11, 'Everybody’s Changing', 'Keane')] },
    { artist: { name: 'U2' }, tracks: [song(20, 'One', 'U2'), song(21, 'With or Without You', 'U2')] },
  ];
  const playing = { id: 'musicbrainz:recording:x', title: 'Viva la vida', artist: 'Coldplay', primaryArtist: 'Coldplay', duration: 241 };
  const radio = composeRadio({ seed, similar, exclude: [playing], count: 7, random: noRandom });
  assert.deepEqual(radio.map(track => track.title),
    ['Yellow', 'Somewhere Only We Know', 'Fix You', 'One', 'Clocks', 'Everybody’s Changing', 'With or Without You']);
  assert.equal(songKey({ title: 'Red Eyes', artist: 'Karan Aujla & Gurlez Akhtar' }), songKey({ title: 'Red Eyes (Remastered)', primaryArtist: 'Karan Aujla' }));
  assert.deepEqual(composeRadio({ seed: [], similar, count: 3, random: noRandom }).map(track => track.title), ['Somewhere Only We Know', 'One', 'Everybody’s Changing']);
});

test('a Deezer song becomes the MusicBrainz recording with its title, a credited artist and a compatible length', async () => {
  const wanted = song(1, 'Red Eyes', 'Karan Aujla & Gurlez Akhtar', { primaryArtist: 'Karan Aujla', duration: 162, covers: ['https://cdn.deezer/red.jpg'], deezerArtistId: 4429104 });
  const results = [
    recording(1, 'Red Eyes', 'Karan Aujla', { duration: 230 }),
    recording(2, 'Red Eyes (live)', 'Karan Aujla & Gurlez Akhtar', { duration: 163 }),
    recording(3, 'Red Eyes', 'Another Singer', { duration: 162 }),
    recording(4, 'Red Eyes', 'Gurlez Akhtar & Karan Aujla', { duration: undefined }),
    recording(5, 'Red Eyes', 'Karan Aujla & Gurlez Akhtar', { duration: 161 }),
  ];
  assert.equal(pickRecording(wanted, results).mbid, mbid(5));
  assert.equal(pickRecording(wanted, results.slice(0, 4)).mbid, mbid(4));
  assert.equal(pickRecording(wanted, results.slice(0, 3)), null);
  let query;
  const found = await findRecording(wanted, undefined, async term => { query = term; return { tracks: results }; });
  assert.equal(query, 'recording:"Red Eyes" AND artist:"Karan Aujla"');
  assert.equal(found.id, `musicbrainz:recording:${mbid(5)}`);
  assert.equal(found.deezerArtistId, 4429104);
  assert.deepEqual(found.artworkUrls, ['https://cdn.deezer/red.jpg', 'https://coverartarchive.org/x']);
  assert.equal(found.artworkUrl, 'https://cdn.deezer/red.jpg');
});

test('YouTube Music radio comes first, without the song playing, songs heard or versions, and Deezer takes over when it fails', async () => {
  const yt = (id, title, artist = 'Karan Aujla') => ({ id: 'youtube:' + id, externalId: id, providerId: 'youtube', title, artist, duration: 200 });
  const playing = yt('redEyes0001', 'Red Eyes');
  const heard = yt('heardSong01', 'Softly');
  const radioSongs = [yt('redEyes0002', 'Red Eyes'), yt('heardSong01', 'Softly'), yt('newSong0001', 'Admirin You'),
    yt('liveSong001', 'Players (Live)'), yt('newSong0002', 'Winning Speech', 'Sidhu Moose Wala')];
  const asked = [];
  const deezerServices = {
    searchArtists: async () => [{ id: 1, name: 'Karan Aujla' }], topTracks: async () => [song(1, 'From Deezer', 'Karan Aujla')],
    relatedArtists: async () => [], findRecording: async candidate => recording(1, candidate.title, candidate.artist),
  };
  const handed = [];
  const services = { ...deezerServices, youtubeRadio: async videoId => { asked.push(videoId); return radioSongs; } };
  const radio = await buildRadio(playing, { exclude: [heard], services, onTrack: track => handed.push(track.title) });
  assert.deepEqual(asked, ['redEyes0001']);
  assert.deepEqual(radio.map(track => track.title), ['Admirin You', 'Winning Speech']);
  assert.deepEqual(handed, ['Admirin You', 'Winning Speech']);
  // A song from another catalog starts the radio of the same song on YouTube Music.
  const other = { id: 'musicbrainz:recording:x', title: 'Red Eyes', artist: 'Karan Aujla', primaryArtist: 'Karan Aujla', duration: 162 };
  await buildRadio(other, { services: { ...services, findYouTubeSong: async () => yt('foundSong01', 'Red Eyes') } });
  assert.equal(asked.at(-1), 'foundSong01');
  const fallback = await buildRadio(playing, { services: { ...services, youtubeRadio: async () => { throw new Error('blocked'); } }, random: noRandom });
  assert.deepEqual(fallback.map(track => track.title), ['From Deezer']);
});

test('the radio finds the Deezer artist by name, hands over each confirmed recording, and reports when there is nothing', async () => {
  const asked = [];
  const services = {
    searchArtists: async name => [{ id: 7, name: name + ' Tribute' }, { id: 892, name }],
    topTracks: async id => { asked.push(id); return id === 892 ? [song(1, 'Yellow', 'Coldplay'), song(2, 'Clocks', 'Coldplay')] : [song(10, 'One', 'U2')]; },
    relatedArtists: async () => [{ id: 3, name: 'U2' }],
    findRecording: async candidate => candidate.title === 'Clocks' ? null : recording(candidate.deezerId, candidate.title, candidate.artist),
  };
  const handed = [];
  const playing = { id: 'musicbrainz:recording:playing', title: 'Fix You', artist: 'Coldplay', primaryArtist: 'Coldplay', duration: 295 };
  const radio = await buildRadio(playing, { services, random: noRandom, onTrack: track => handed.push(track.title) });
  assert.deepEqual(asked, [892, 3]);
  assert.deepEqual(radio.map(track => track.title), ['Yellow', 'One']);
  assert.deepEqual(handed, ['Yellow', 'One']);
  const fromRadio = await buildRadio({ ...playing, deezerArtistId: 892 }, { services: { ...services, searchArtists: async () => assert.fail('no search') }, random: noRandom });
  assert.equal(fromRadio.length, 2);
  await assert.rejects(buildRadio(playing, { services: { ...services, findRecording: async () => { throw new Error('offline'); } }, random: noRandom }),
    /MusicBrainz no respondió/);
  await assert.rejects(buildRadio({ id: 'local:1', title: 'Pista', artist: 'Tu música' }, { services }), /no conoce/);
  await assert.rejects(buildRadio(playing, { services: { ...services, topTracks: async () => [], relatedArtists: async () => [] } }), /No hay recomendaciones/);
});
