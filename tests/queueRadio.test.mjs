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
const { buildRadio, composeRadio, radioServices } = await import('../src/library/radio.js');
hooks.deregister();

const song = (index, title, artist, extra = {}) => ({ id: 'deezer:' + index, providerId: 'deezer', title, artist, primaryArtist: artist, duration: 200, ...extra });
const noRandom = () => 0;

test('Deezer answers are shared and cached, and its in-body errors are reported', async () => {
  deezer.clearDeezerCache();
  const requests = [];
  const fetchImpl = async url => {
    requests.push(url);
    if (url.includes('/related')) return Response.json({ data: [{ id: 2, name: 'Keane', nb_fan: 10 }, { id: 892, name: 'Coldplay' }] });
    if (url.includes('search/artist')) return Response.json({ error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } });
    return Response.json({ data: [{ id: 1, title: 'Yellow', title_short: 'Yellow', duration: 266, artist: { id: 892, name: 'Coldplay' }, album: {} }] });
  };
  const [first, second] = await Promise.all([deezer.askDeezer('artist/892/top', { fetchImpl }), deezer.askDeezer('artist/892/top', { fetchImpl })]);
  assert.equal(first, second);
  assert.deepEqual((await deezer.getDeezerRelatedArtists(892, { fetchImpl })).map(artist => artist.name), ['Keane']);
  assert.deepEqual(requests, ['https://api.deezer.com/artist/892/top', 'https://api.deezer.com/artist/892/related?limit=10']);
  await assert.rejects(deezer.searchDeezerArtists('Coldplay', { fetchImpl }), /limitando/);
});

test('the radio alternates the artist playing with related artists, without versions, repeats or songs already heard', () => {
  const seed = [
    song(1, 'Viva la Vida', 'Coldplay'), song(2, 'Yellow', 'Coldplay'), song(3, 'Yellow (Live in Buenos Aires)', 'Coldplay'),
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

test('the songs Deezer chooses are songs of the catalogue, ready to play, and nothing else is asked for them', async ({ mock }) => {
  deezer.clearDeezerCache();
  const fetch = mock.method(globalThis, 'fetch', async url => Response.json(String(url).includes('/related') ? { data: [] }
    : { data: [{ id: 3135556, title: 'Red Eyes', duration: 162, artist: { id: 4429104, name: 'Karan Aujla' }, contributors: [{ name: 'Karan Aujla' }, { name: 'Gurlez Akhtar' }],
      album: { id: 7, title: 'Making Memories', cover_big: 'https://cdn.example/big.jpg' } }, { id: 9, title: 'Softly (Live)', duration: 170, artist: { id: 4429104, name: 'Karan Aujla' } }] }));
  const radio = await buildRadio({ id: 'deezer:1', title: 'Players', artist: 'Karan Aujla', creatorId: 'deezer:artist:4429104' }, { services: radioServices });
  assert.deepEqual(radio.map(({ id, providerId, title, artist, album, duration }) => ({ id, providerId, title, artist, album, duration })),
    [{ id: 'deezer:3135556', providerId: 'deezer', title: 'Red Eyes', artist: 'Karan Aujla & Gurlez Akhtar', album: 'Making Memories', duration: 162 }]);
  // The best known of the artist and those like them: two questions, and not one more for each song.
  assert.equal(fetch.mock.callCount(), 2);
  deezer.clearDeezerCache();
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
    relatedArtists: async () => [],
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

test('the radio finds the Deezer artist by name, hands over each song, and reports when there is nothing', async () => {
  const asked = [];
  const services = {
    searchArtists: async name => [{ id: 7, name: name + ' Tribute' }, { id: 892, name }],
    topTracks: async id => { asked.push(id); return id === 892 ? [song(1, 'Yellow', 'Coldplay'), song(2, 'Clocks', 'Coldplay')] : [song(10, 'One', 'U2')]; },
    relatedArtists: async () => [{ id: 3, name: 'U2' }],
  };
  const handed = [];
  const playing = { id: 'musicbrainz:recording:playing', title: 'Fix You', artist: 'Coldplay', primaryArtist: 'Coldplay', duration: 295 };
  const radio = await buildRadio(playing, { services, random: noRandom, onTrack: track => handed.push(track.title) });
  assert.deepEqual(asked, [892, 3]);
  assert.deepEqual(radio.map(track => track.title), ['Yellow', 'One', 'Clocks']);
  assert.deepEqual(handed, ['Yellow', 'One', 'Clocks']);
  const fromRadio = await buildRadio({ ...playing, creatorId: 'deezer:artist:892' }, { services: { ...services, searchArtists: async () => assert.fail('no search') }, random: noRandom });
  assert.equal(fromRadio.length, 3);
  await assert.rejects(buildRadio({ id: 'local:1', title: 'Pista', artist: 'Tu música' }, { services }), /No hay artistas parecidos/);
  await assert.rejects(buildRadio(playing, { services: { ...services, topTracks: async () => [], relatedArtists: async () => [] } }), /No hay recomendaciones/);
});
