import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { initialPlaybackQueue, playbackQueueReducer } from '../src/playback/playbackQueue.js';
import {
  asHeard, attachVersions, chooseVideo, dropHeard, findHeard, forgetVersions, heardVideoId, learnAlbum, onSongsFound, soundOf,
} from '../src/services/songVersions.js';
import { songOfVideo, soundingVideoId, videoQuery } from '../src/services/youtubeData.js';
import { findOnYouTubeMusic, parseCollectionPage, resetMusicPause } from '../src/services/youtubeMusic.js';

beforeEach(() => {
  forgetVersions();
  resetMusicPause();
});

const RECORD = 'MUSIC_VIDEO_TYPE_ATV';
const VIDEO = 'MUSIC_VIDEO_TYPE_OMV';
const UPLOAD = 'MUSIC_VIDEO_TYPE_UGC';
const still = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const picture = id => `https://lh3.googleusercontent.com/${id}=w544-h544-l90-rj`;

/** A song of YouTube Music as the app has it. The id says which one it is and fills the eleven characters of a video. */
const entry = (musicVideoType, id, title, artist, duration, more = {}) => {
  const videoId = id.padEnd(11, '0');
  return { id: 'youtube:' + videoId, providerId: 'youtube', externalId: videoId, title, artist, primaryArtist: artist.split(/, | y | & /)[0], duration,
    musicVideoType, artworkUrl: musicVideoType === RECORD ? picture(videoId) : still(videoId), ...more };
};
const video = (...given) => entry(VIDEO, ...given);
const upload = (...given) => entry(UPLOAD, ...given);
const song = (id, title, artist, duration, album) => entry(RECORD, id, title, artist, duration, { album, albumId: 'MPREb_' + id });

/** What the catalogue answers, in the shape the app reads, and what it was asked. */
function catalogue({ songs = [], details = [], lists = {}, fails = false, waits = null } = {}) {
  const asked = [];
  const run = (text, endpoint) => ({ text, ...(endpoint ? { navigationEndpoint: endpoint } : {}) });
  const minutes = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const watch = track => ({ watchEndpoint: { videoId: track.externalId, watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: track.musicVideoType } } } });
  const album = track => (track.album ? [{ text: ' • ' }, run(track.album, { browseEndpoint: { browseId: track.albumId,
    browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ALBUM' } } } })] : []);
  const row = track => ({ musicResponsiveListItemRenderer: {
    thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: track.artworkUrl, width: 120 }] } } },
    flexColumns: [
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [run(track.title, watch(track))] } } },
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: track.artist }, ...album(track), { text: ' • ' }, { text: minutes(track.duration) }] } } },
    ],
    playlistItemData: { videoId: track.externalId },
  } });
  const panel = track => ({ playlistPanelVideoRenderer: { videoId: track.externalId, title: { runs: [{ text: track.title }] },
    longBylineText: { runs: [{ text: track.artist }] }, lengthText: { runs: [{ text: minutes(track.duration) }] },
    thumbnail: { thumbnails: [{ url: track.artworkUrl, width: 480 }] }, navigationEndpoint: watch(track) } });
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    const endpoint = url.match(/v1\/([\w/]+)/)[1];
    asked.push([endpoint, body.query ?? body.browseId ?? body.videoIds?.join()]);
    // As a real request, it ends when the app lets go of it.
    if (waits) await Promise.race([waits, new Promise((_, reject) => { options.signal?.addEventListener('abort', () => reject(options.signal.reason), { once: true }); })]);
    if (fails) throw new TypeError('Network request failed');
    if (endpoint === 'music/get_queue') return Response.json({ queueDatas: details.filter(track => body.videoIds.includes(track.externalId)).map(track => ({ content: panel(track) })) });
    return Response.json({ contents: { musicShelfRenderer: { contents: (endpoint === 'search' ? songs : lists[body.browseId] ?? []).map(row) } } });
  };
  return { fetchImpl, asked };
}

/** The storage of the device. */
function storage(kept = {}) {
  const values = new Map(Object.entries(kept));
  return { values, getItem: async key => values.get(key) ?? null, setItem: async (key, value) => { values.set(key, value); } };
}

const tqgVideo = video('tqgVideo', 'KAROL G, Shakira - TQG (Official Video)', 'KAROL G y Shakira', 217);
const tqgSong = song('tqgSong', 'TQG', 'KAROL G y Shakira', 198, 'MAÑANA SERÁ BONITO');

test('the song of the record is found for a music video that lasts longer, says more in its title or has its guests written another way', () => {
  const cases = [
    [tqgVideo, tqgSong],
    [video('thriller', 'Michael Jackson - Thriller (Official 4K Video)', 'Michael Jackson', 822), song('thrillerS', 'Thriller', 'Michael Jackson', 358, 'Thriller')],
    [video('titi', 'Bad Bunny - Tití Me Preguntó (Video Oficial) | Un Verano Sin Ti', 'Bad Bunny', 291), song('titiS', 'Tití Me Preguntó', 'Bad Bunny', 244, 'Un Verano Sin Ti')],
    [video('uptown', 'Uptown Funk (con Bruno Mars)', 'Mark Ronson', 271), song('uptownS', 'Uptown Funk (con Bruno Mars)', 'Mark Ronson', 270, 'Uptown Special')],
    [video('perla', 'La Perla (con Yahritza Y Su Esencia)', 'ROSALÍA', 210), song('perlaS', 'La Perla', 'ROSALÍA y Yahritza Y Su Esencia', 196, 'LUX')],
    // The one of the record may be longer: the video cuts it.
    [video('diggity', 'No Diggity (Official Music Video) (con Dr. Dre y Queen Pen)', 'Blackstreet', 271), song('diggityS', 'No Diggity (con Dr. Dre y Queen Pen)', 'Blackstreet', 305, 'Another Level')],
    [video('chispa', 'Héroes del Silencio - La chispa adecuada', 'Enrique Bunbury', 273), song('chispaS', 'La chispa adecuada (Remaster 2018)', 'Héroes del Silencio', 301, 'Canciones 1987-2017')],
    // Somebody uploaded it, and says in the title whose it is.
    [upload('matador', 'Los Fabulosos Cadillacs - Matador MTV.', 'jenninavarro', 281), song('matadorS', 'Matador (Remasterizado 2008)', 'Los Fabulosos Cadillacs', 276, 'Vasos Vacíos')],
  ];
  for (const [given, expected] of cases) assert.equal(songOfVideo(given, [expected])?.externalId, expected.externalId, given.title);
});

test('another performance is never given for a video, nor the other way round, and a song of somebody else neither', () => {
  const cases = [
    ['a live take', video('nieve', 'La Nieve (Live in Madrid 2026)', 'Guitarricadelafuente', 254), song('nieveS', 'La Nieve (Original song from the film La Bola Negra)', 'Guitarricadelafuente', 245, 'La Nieve')],
    ['a remix', video('mirame', 'MÍRAME (REMIX)', 'Blessd, Anuel AA y Ovy On The Drums', 239), song('mirameS', 'Mírame', 'Blessd y Ovy On The Drums', 158, 'Mírame')],
    ['a karaoke', upload('karaoke', 'Los Gatos - Viento dile a la lluvia (karaoke)', 'Izalco72', 179), song('karaokeS', 'Viento, Dile a la Lluvia', 'Los Gatos', 170, 'Los Gatos')],
    ['a live record for the studio video', video('amada', 'Roberto Carlos - Amada Amante (Video Oficial)', 'Roberto Carlos', 250), song('amadaS', 'Amada Amante', 'Roberto Carlos', 252, 'En Vivo')],
    ['a karaoke record', video('beso', 'Un beso y una flor', 'Nino Bravo', 260), song('besoS', 'Un Beso Y Una Flor (Versión Karaoke)', 'Nino Bravo', 262, 'Cantemos')],
    ['a song of the same name by somebody else', video('luna', 'Pídeme La Luna', 'Allan M', 228), song('lunaS', 'Pideme La Luna', 'El Sentir De La Bachata', 230, 'Lo Mejor')],
    ['another song of the same artist', video('hello', 'Adele - Hello (Official Music Video)', 'Adele', 367), song('helloS', 'Someone Like You', 'Adele', 285, '21')],
    ['an upload that lasts something else', upload('kraken', 'Kraken - Lenguaje de mi piel', 'magodarck88', 268), song('krakenS', 'Lenguaje de Mi Piel', 'Kraken', 327, 'Filarmónico')],
  ];
  for (const [name, given, wrong] of cases) assert.equal(songOfVideo(given, [wrong]), null, name);
  // And only a song of a record is one: another video of the same song is not.
  assert.equal(songOfVideo(tqgVideo, [video('tqgLyric', 'TQG', 'KAROL G y Shakira', 198)]), null);
});

test('among several songs of the record, the one with fewer words left over wins, and at the same the one the catalogue ranks first', () => {
  const given = video('shape', 'Ed Sheeran - Shape of You (Official Music Video)', 'Ed Sheeran', 264);
  const first = song('shapeA', 'Shape of You', 'Ed Sheeran', 234, '÷ (Deluxe)');
  const second = song('shapeB', 'Shape of You', 'Ed Sheeran', 234, '÷');
  assert.equal(songOfVideo(given, [first, second]), first);
  assert.equal(songOfVideo(given, [song('shapeC', 'You', 'Ed Sheeran', 234, 'Otro'), second]), second);
});

test('the search for the song says its title and who sings it, without the notes of the video', () => {
  assert.equal(videoQuery(tqgVideo), 'karol g shakira tqg');
  assert.equal(videoQuery(video('crazy', 'Crazy In Love', 'Beyoncé', 237)), 'crazy in love Beyoncé');
  // Who uploads the song of somebody else does not sing it.
  assert.equal(videoQuery(upload('gatos', 'Los Gatos - Ayer Nomás', 'MrLucho50000', 131)), 'los gatos ayer nomas');
});

test('a video sounds as the song of its record: the song keeps its id and takes its title, credits, length, album and cover', async () => {
  const { fetchImpl, asked } = catalogue({ songs: [tqgSong] });
  let told = 0;
  const stop = onSongsFound(() => { told++; });
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgSong.externalId);
  stop();
  assert.equal(told, 1);
  assert.deepEqual(asked, [['search', videoQuery(tqgVideo)]]);
  const heard = asHeard(tqgVideo);
  assert.deepEqual([heard.id, heard.externalId, heard.heardId, heard.title, heard.artist, heard.duration, heard.album],
    [tqgVideo.id, tqgVideo.externalId, tqgSong.externalId, 'TQG', 'KAROL G y Shakira', 198, 'MAÑANA SERÁ BONITO']);
  assert.equal(heard.artworkUrl, picture(tqgSong.externalId));
  assert.equal(heardVideoId(tqgVideo), tqgSong.externalId);
  assert.equal(soundingVideoId(heard), tqgSong.externalId);
  assert.equal(soundingVideoId(tqgVideo), tqgVideo.externalId);
  // It is the same object once it is known, so that nothing is drawn again; and it is not asked for twice.
  assert.equal(asHeard(heard), heard);
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgSong.externalId);
  assert.equal(asked.length, 1);
});

test('a song that already is the one of its record is not asked for, nor one of another catalogue or a broadcast', async () => {
  const { fetchImpl, asked } = catalogue();
  assert.equal(await findHeard(tqgSong, { fetchImpl }), tqgSong.externalId);
  assert.equal(asHeard(tqgSong), tqgSong);
  assert.equal(await findHeard({ id: 'audius:AbC', title: 'Una', artist: 'Alguien' }, { fetchImpl }), null);
  assert.equal(await findHeard({ ...tqgVideo, live: true }, { fetchImpl }), tqgVideo.externalId);
  assert.deepEqual(asked, []);
});

test('of a song saved before, which says nothing of what it is, the catalogue says it first', async () => {
  const saved = { id: tqgVideo.id, title: 'TQG', artist: 'KAROL G y Shakira', duration: 217 };
  const first = catalogue({ details: [tqgVideo], songs: [tqgSong] });
  assert.equal(await findHeard(saved, first), tqgSong.externalId);
  assert.deepEqual(first.asked.map(([endpoint]) => endpoint), ['music/get_queue', 'search']);
  // One that is the song itself needs no search, and that is remembered.
  const plain = { id: tqgSong.id, title: 'TQG', artist: 'KAROL G y Shakira', duration: 198 };
  const second = catalogue({ details: [tqgSong] });
  assert.equal(await findHeard(plain, second), tqgSong.externalId);
  assert.equal(await findHeard(plain, second), tqgSong.externalId);
  assert.deepEqual(second.asked.map(([endpoint]) => endpoint), ['music/get_queue']);
});

test('without an answer the video is heard as before, and the song is looked for the next time', async () => {
  const broken = catalogue({ fails: true });
  assert.equal(await findHeard(tqgVideo, broken), tqgVideo.externalId);
  assert.equal(asHeard(tqgVideo), tqgVideo);
  const { fetchImpl } = catalogue({ songs: [tqgSong] });
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgSong.externalId);
});

test('a slow catalogue does not hold the song that is played: the video sounds, and the song of the record is there the next time', async () => {
  let answer = () => {};
  const slow = catalogue({ songs: [tqgSong], waits: new Promise(resolve => { answer = resolve; }) });
  assert.equal(await findHeard(tqgVideo, { ...slow, wait: 20 }), tqgVideo.externalId);
  const found = new Promise(resolve => { const stop = onSongsFound(() => { stop(); resolve(undefined); }); });
  answer();
  await found;
  assert.equal(heardVideoId(tqgVideo), tqgSong.externalId);
  assert.equal(slow.asked.length, 1);
});

test('a catalogue that made one song wait for nothing does not make the next ones wait, until it answers', async () => {
  let answer = () => {};
  const slow = catalogue({ songs: [tqgSong], waits: new Promise(resolve => { answer = resolve; }) });
  const again = id => video(id, 'KAROL G, Shakira - TQG (Official Video)', 'KAROL G y Shakira', 217);
  await findHeard(tqgVideo, { ...slow, wait: 20 });
  const started = Date.now();
  assert.equal(await findHeard(again('second'), { ...slow, wait: 5000 }), 'second00000');
  assert.ok(Date.now() - started < 1000);
  // It is asked all the same, and with its answer the songs wait for it again.
  const both = new Promise(resolve => { let left = 2; const stop = onSongsFound(() => { if (!--left) { stop(); resolve(undefined); } }); });
  answer();
  await both;
  assert.deepEqual([heardVideoId(tqgVideo), heardVideoId(again('second'))], [tqgSong.externalId, tqgSong.externalId]);
  assert.equal(await findHeard(again('third'), catalogue({ songs: [tqgSong], waits: new Promise(resolve => setTimeout(resolve, 30)) })), tqgSong.externalId);
});

test('a song that is no longer wanted stops waiting at once', async () => {
  const slow = catalogue({ songs: [tqgSong], waits: new Promise(resolve => setTimeout(resolve, 200)) });
  const controller = new AbortController();
  const started = Date.now();
  const heard = findHeard(tqgVideo, { ...slow, signal: controller.signal });
  setTimeout(() => controller.abort(), 10);
  assert.equal(await heard, tqgVideo.externalId);
  assert.ok(Date.now() - started < 150);
});

test('two that ask for the same video at once ask the catalogue once', async () => {
  const { fetchImpl, asked } = catalogue({ songs: [tqgSong] });
  assert.deepEqual(await Promise.all([findHeard(tqgVideo, { fetchImpl }), findHeard(tqgVideo, { fetchImpl })]), [tqgSong.externalId, tqgSong.externalId]);
  assert.equal(asked.length, 1);
});

test('an album learns all its songs with one request: the same title and length, in order', async () => {
  const of = (list, type) => list.map(([id, title, duration]) => entry(type, id, title, 'Bad Bunny', duration, { album: 'Un Verano Sin Ti', albumId: 'MPREb_verano' }));
  // The rows of the album say the length of the record, with the id of the video.
  const rows = of([['vMoscow', 'Moscow Mule', 245], ['vTiti', 'Tití Me Preguntó', 244], ['vInter1', 'Interludio', 60], ['vInter2', 'Interludio', 61], ['vOther', 'Otra', 100]], VIDEO);
  const record = of([['sMoscow', 'Moscow Mule', 246], ['sTiti', 'Tití Me Preguntó', 244], ['sInter1', 'Interludio', 60], ['sInter2', 'Interludio', 61]], RECORD);
  const { fetchImpl, asked } = catalogue({ lists: { VLOLAK5uy_verano: record }, songs: [] });
  await learnAlbum('OLAK5uy_verano', rows, { fetchImpl });
  assert.deepEqual(asked, [['browse', 'VLOLAK5uy_verano']]);
  assert.deepEqual(rows.map(heardVideoId), [...record.map(track => track.externalId), rows[4].externalId]);
  assert.deepEqual(rows.slice(0, 2).map(track => asHeard(track).title), ['Moscow Mule', 'Tití Me Preguntó']);
  // Everything known: nothing more is asked for. The one that was not there is looked for when it is going to sound.
  await learnAlbum('OLAK5uy_verano', rows.slice(0, 4), { fetchImpl });
  assert.equal(asked.length, 1);
  await findHeard(rows[4], { fetchImpl });
  assert.deepEqual(asked.at(-1), ['search', videoQuery(rows[4])]);
});

test('a song of an album that is played while the album is on its way waits for it instead of searching', async () => {
  const { fetchImpl, asked } = catalogue({ lists: { VLOLAK5uy_bonito: [tqgSong] }, waits: new Promise(resolve => setTimeout(resolve, 20)) });
  const row = { ...tqgVideo, title: 'TQG', duration: 198 };
  learnAlbum('OLAK5uy_bonito', [row], { fetchImpl });
  assert.equal(await findHeard(row, { fetchImpl }), tqgSong.externalId);
  assert.deepEqual(asked.map(([endpoint]) => endpoint), ['browse']);
});

test('an album names the list of its audio', () => {
  const data = list => ({ header: { musicResponsiveHeaderRenderer: { title: { runs: [{ text: 'Un Verano Sin Ti' }] } } },
    contents: { musicShelfRenderer: { contents: [{ musicResponsiveListItemRenderer: { flexColumns: [], menu: { menuRenderer: { items: [
      { menuNavigationItemRenderer: { navigationEndpoint: { watchPlaylistEndpoint: { playlistId: 'RDAMVMvTiti000000' } } } },
      { menuNavigationItemRenderer: { navigationEndpoint: { watchEndpoint: { playlistId: list } } } }] } } } }] } } });
  assert.equal(parseCollectionPage(data('OLAK5uy_verano'), 'MPREb_verano').audioList, 'OLAK5uy_verano');
  assert.equal(parseCollectionPage(data('PLother'), 'MPREb_verano').audioList, undefined);
  // The list of a playlist is the one somebody made, with its videos.
  assert.equal(parseCollectionPage(data('OLAK5uy_verano'), 'VLPLmine').audioList, undefined);
});

test('what was found is kept on the device, and a video without a song is looked for again after two weeks', async () => {
  const day = 24 * 3600_000;
  const kept = [
    [tqgVideo.externalId, { at: Date.now() - 300 * day, song: { id: tqgSong.externalId, title: 'TQG', artist: 'KAROL G y Shakira', duration: 198 } }],
    ['recent00000', { at: Date.now() - 3 * day, song: null }],
    ['longago0000', { at: Date.now() - 20 * day, song: null }],
    ['broken00000', { at: Date.now(), song: { title: 'sin vídeo' } }],
  ];
  await attachVersions({ storage: storage({ 'folio.youtube.versions.v1': JSON.stringify(kept) }) });
  const { fetchImpl, asked } = catalogue();
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgSong.externalId);
  assert.equal(await findHeard(video('recent', 'Una', 'Alguien', 100), { fetchImpl }), 'recent00000');
  assert.deepEqual(asked, []);
  await findHeard(video('longago', 'Una', 'Alguien', 100), { fetchImpl });
  await findHeard(video('broken', 'Una', 'Alguien', 100), { fetchImpl });
  assert.equal(asked.length, 2);
});

test('what is kept and cannot be read leaves the app as new', async () => {
  await attachVersions({ storage: storage({ 'folio.youtube.versions.v1': '{no' }) });
  const { fetchImpl } = catalogue({ songs: [tqgSong] });
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgSong.externalId);
});

test('a song that is gone from the catalogue gives its place back to the video', async () => {
  const { fetchImpl } = catalogue({ songs: [tqgSong] });
  await findHeard(tqgVideo, { fetchImpl });
  dropHeard(tqgVideo);
  assert.equal(heardVideoId(tqgVideo), tqgVideo.externalId);
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgVideo.externalId);
});

test('the listener may want the sound of the video, and go back', async () => {
  const { fetchImpl, asked } = catalogue({ songs: [tqgSong] });
  // Nothing to choose while no other recording of it is known.
  assert.equal(soundOf(tqgVideo), null);
  chooseVideo(tqgVideo, true);
  assert.equal(soundOf(tqgVideo), null);
  await findHeard(tqgVideo, { fetchImpl });
  const heard = asHeard(tqgVideo);
  assert.equal(soundOf(heard), 'record');
  chooseVideo(heard, true);
  assert.equal(soundOf(heard), 'video');
  assert.equal(heardVideoId(heard), tqgVideo.externalId);
  const back = asHeard(heard);
  assert.equal(back.heardId, undefined);
  // The length was the one of the record: the player says the one of the video.
  assert.equal(back.duration, undefined);
  assert.equal(await findHeard(heard, { fetchImpl }), tqgVideo.externalId);
  assert.equal(asked.length, 1);
  chooseVideo(back, false);
  assert.equal(soundOf(back), 'record');
  assert.equal(await findHeard(tqgVideo, { fetchImpl }), tqgSong.externalId);
  assert.equal(asked.length, 1);
});

test('what the listener chose is kept however many songs come after', async () => {
  const device = storage();
  await attachVersions({ storage: device });
  const { fetchImpl } = catalogue({ songs: [tqgSong] });
  await findHeard(tqgVideo, { fetchImpl });
  chooseVideo(tqgVideo, true);
  const many = Array.from({ length: 1300 }, (_, index) => video('m' + (1000 + index) + 'x', 'Una', 'Alguien', 100));
  for (const track of many) dropHeard(track);
  assert.equal(soundOf(tqgVideo), 'video');
  // The oldest of the others are let go.
  const empty = catalogue();
  await findHeard(many[0], empty);
  await findHeard(many.at(-1), empty);
  assert.equal(empty.asked.length, 1);
});

test('the queue takes what is known of its songs without starting anything again', () => {
  const others = [video('one', 'Una', 'Alguien', 100), video('two', 'Dos', 'Alguien', 100)];
  const started = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: tqgVideo, tracks: [tqgVideo, others[0]] });
  const playing = playbackQueueReducer(started, { type: 'enqueue', track: others[1] });
  const heard = { ...tqgVideo, heardId: tqgSong.externalId, title: 'TQG', duration: 198 };
  const next = playbackQueueReducer(playing, { type: 'describe', songs: [heard, { ...others[1], title: 'Dos (disco)' }] });
  assert.equal(next.revision, playing.revision);
  assert.deepEqual([next.current.title, next.current.duration, next.current.heardId], ['TQG', 198, tqgSong.externalId]);
  // The place of each one stays, and who put it there: the one put by hand goes first.
  assert.deepEqual(playing.upNext.map(track => [track.id, track.queued ?? false]), [[others[1].id, true], [others[0].id, false]]);
  assert.deepEqual(next.upNext.map(track => [track.id, track.title, track.queued ?? false]), [[others[1].id, 'Dos (disco)', true], [others[0].id, 'Una', false]]);
  assert.equal(playbackQueueReducer(playing, { type: 'describe', songs: [tqgSong] }), playing);
});

test('of a song of another catalogue, the one of the record goes before any video', async () => {
  const wanted = { id: 'musicbrainz:recording:bcb812c7-1311-4141-b520-0dfa0dd6ef49', title: 'TQG', artist: 'KAROL G', duration: 198 };
  // The official video says the artist and the title in full; the song, only its title.
  const official = video('tqgOmv', 'KAROL G, Shakira - TQG (Official Video)', 'KAROL G', 200);
  const { fetchImpl } = catalogue({ songs: [official, song('tqgAtv', 'TQG', 'KAROL G y Shakira', 199, 'MAÑANA SERÁ BONITO')] });
  assert.equal((await findOnYouTubeMusic(wanted, { fetchImpl }))[0], 'tqgAtv00000');
});
