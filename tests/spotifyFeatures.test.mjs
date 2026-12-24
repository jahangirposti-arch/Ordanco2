import assert from 'node:assert/strict';
import test from 'node:test';
import { importFailure, parsePlaylistLink, plainSpotifyTitle, readSpotify } from '../src/services/playlistImport.js';
import { firstCredit } from '../src/services/youtubeCredit.js';
import { getYouTubeAudio, resetVisitorData } from '../src/services/youtubeAudio.js';

test('playlist links from YouTube Music, YouTube and Spotify are recognised; anything else is not', () => {
  assert.deepEqual(parsePlaylistLink('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'), { source: 'spotify', kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
  assert.deepEqual(parsePlaylistLink('https://open.spotify.com/intl-es/album/4aawyAB9vmqN3uQ7FjRGTy'), { source: 'spotify', kind: 'album', id: '4aawyAB9vmqN3uQ7FjRGTy' });
  assert.deepEqual(parsePlaylistLink('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M'), { source: 'spotify', kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
  assert.deepEqual(parsePlaylistLink('https://music.youtube.com/playlist?list=RDCLAK5uy_kmPRjHDECIcuVwnKsx2Ng7fyNgFKWNJFs'), { source: 'youtube', id: 'VLRDCLAK5uy_kmPRjHDECIcuVwnKsx2Ng7fyNgFKWNJFs' });
  assert.deepEqual(parsePlaylistLink('https://www.youtube.com/watch?v=abc&list=PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i'), { source: 'youtube', id: 'VLPL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i' });
  assert.deepEqual(parsePlaylistLink('https://music.youtube.com/browse/MPREb_debi12345'), { source: 'youtube', id: 'MPREb_debi12345' });
  assert.equal(parsePlaylistLink('https://open.spotify.com/track/1o9mAOmNm3wT2NdyGV1Ard'), null);
  assert.equal(parsePlaylistLink('hola'), null);
});

test('Spotify edition suffixes are dropped so the song matches its YouTube Music title', () => {
  assert.equal(plainSpotifyTitle('Bohemian Rhapsody - Remastered 2011'), 'Bohemian Rhapsody');
  assert.equal(plainSpotifyTitle('Despacito - Remix'), 'Despacito');
  assert.equal(plainSpotifyTitle('Hotel California - Live'), 'Hotel California');
  // A dash that is part of the title stays.
  assert.equal(plainSpotifyTitle('Bzrp Music Sessions, Vol. 53'), 'Bzrp Music Sessions, Vol. 53');
  assert.equal(plainSpotifyTitle('Love - Hate'), 'Love - Hate');
});

test('a public Spotify playlist is read from its embed page: name, titles, artists and lengths', async () => {
  const entity = { name: 'Today’s Top Hits', trackList: [
    { title: 'Babydoll', subtitle: 'Jamie Miller', duration: 178822 },
    { title: 'Song - Remastered 2011', subtitle: 'Artist, Guest', duration: 200000 },
  ] };
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } })}</script></html>`;
  const requested = [];
  const fetchImpl = async url => { requested.push(url); return new Response(html); };
  const playlist = await readSpotify({ kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' }, { fetchImpl });
  assert.equal(requested[0], 'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(playlist.title, 'Today’s Top Hits');
  assert.deepEqual(playlist.songs, [
    { title: 'Babydoll', artist: 'Jamie Miller', duration: 179 },
    { title: 'Song', artist: 'Artist, Guest', duration: 200 },
  ]);
  await assert.rejects(readSpotify({ kind: 'playlist', id: 'x' }, { fetchImpl: async () => new Response('<html></html>') }), /pública/);
  await assert.rejects(readSpotify({ kind: 'playlist', id: 'x' }, { fetchImpl: async () => new Response('', { status: 404 }) }), /privada/);
});

test('the first credited artist is the artist alone', () => {
  assert.equal(firstCredit('Quevedo y Elvis Crespo'), 'Quevedo');
  assert.equal(firstCredit('KAROL G, Judeline y rusowsky'), 'KAROL G');
  assert.equal(firstCredit('Bad Bunny feat. Drake'), 'Bad Bunny');
  assert.equal(firstCredit('Defeat the Night'), 'Defeat the Night');
});

test('the YouTube audio source carries the song loudness YouTube measured, for volume normalisation', async () => {
  resetVisitorData();
  const aac = { itag: 140, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, contentLength: '3000', loudnessDb: 6.03, url: 'https://rr1.googlevideo.com/aac?clen=3000' };
  const fetchImpl = async url => (url.includes('/youtubei/v1/player')
    ? Response.json({ playabilityStatus: { status: 'OK' }, videoDetails: { videoId: 'video123456' }, streamingData: { adaptiveFormats: [aac] } })
    : new Response(null, { status: 206 }));
  const source = await getYouTubeAudio('video123456', { platform: 'android', fetchImpl });
  assert.equal(source.loudnessDb, 6.03);
});

test('a playlist that does not come is explained in the words of the app', () => {
  assert.equal(importFailure(new Error('Spotify no respondió.')), 'Spotify no respondió.');
  for (const error of [new TypeError('Network request failed'), new SyntaxError('JSON Parse error'), undefined]) assert.match(importFailure(error), /^No se pudo importar la playlist\./);
});
