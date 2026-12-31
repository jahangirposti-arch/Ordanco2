import assert from 'node:assert/strict';
import test from 'node:test';
import { remoteCatalogId } from '../src/catalog/remoteCatalog.js';
import { playsFromYouTube, youtubeVideoId } from '../src/services/youtubeData.js';
import {
  getCollectionPage, getSongs, isSameSong, musicClient, parseArtistPage, parseCollectionPage, parseSearch, parseUpNext, resetMusicPause, searchMusic,
} from '../src/services/youtubeMusic.js';
import { resetVisitorData } from '../src/services/youtubeAudio.js';

const ARTIST = 'MUSIC_PAGE_TYPE_ARTIST';
const ALBUM = 'MUSIC_PAGE_TYPE_ALBUM';
const karan = 'UCkaranAujla00000000000a';
const gurlez = 'UCgurlezAkhtar000000000b';
const run = (text, browseId, pageType) => ({ text, ...(browseId ? { navigationEndpoint: { browseEndpoint: {
  browseId, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType } } } } } : {}) });
const sep = { text: ' • ' };
const cover = name => ({ musicThumbnailRenderer: { thumbnail: { thumbnails: [
  { url: `https://lh3.googleusercontent.com/${name}=w60-h60-l90-rj`, width: 60, height: 60 },
  { url: `https://lh3.googleusercontent.com/${name}=w120-h120-l90-rj`, width: 120, height: 120 },
] } } });
const watch = (videoId, type = 'MUSIC_VIDEO_TYPE_ATV') => ({ watchEndpoint: { videoId, watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: type } } } });
function item({ videoId, title, columns = [], fixed, thumbnail, browse, type, grey }) {
  return { musicResponsiveListItemRenderer: {
    ...(thumbnail ? { thumbnail } : {}),
    flexColumns: [
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: title, ...(videoId ? { navigationEndpoint: watch(videoId, type) } : {}) }] } } },
      ...columns.map(runs => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs } } })),
    ],
    ...(fixed ? { fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: { runs: [{ text: fixed }] } } }] } : {}),
    ...(videoId ? { playlistItemData: { videoId } } : {}),
    ...(browse ? { navigationEndpoint: run('', browse.id, browse.type).navigationEndpoint } : {}),
    ...(grey ? { musicItemRendererDisplayPolicy: 'MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT' } : {}),
  } };
}
const shelf = (contents, extra = {}) => ({ contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: {
  contents: [{ musicShelfRenderer: { contents, ...extra } }] } } } }] } } });

test('song results keep the full credit, album, length and a large cover; episodes and unknown rows are skipped', () => {
  const page = parseSearch(shelf([
    item({ videoId: 'redEyes0001', title: 'Red Eyes', thumbnail: cover('red'), columns: [[
      run('Karan Aujla', karan, ARTIST), { text: ' & ' }, run('Gurlez Akhtar', gurlez, ARTIST), sep,
      run('Making Memories', 'MPREb_album0001', ALBUM), sep, { text: '2:42' }]] }),
    item({ videoId: 'various0001', title: 'Mix Song', thumbnail: cover('mix'), columns: [[{ text: 'Various Artists' }, sep, { text: '3:05' }]] }),
    item({ videoId: 'podcast0001', title: 'Episode', type: 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE', columns: [[{ text: 'Show' }]] }),
    item({ title: 'No video' }),
  ], { continuations: [{ nextContinuationData: { continuation: 'NEXT-PAGE' } }] }), 'songs');
  assert.equal(page.continuation, 'NEXT-PAGE');
  assert.equal(page.entries.length, 2);
  const [song, loose] = page.entries;
  assert.equal(song.id, 'youtube:redEyes0001');
  assert.equal(song.providerId, 'youtube');
  assert.equal(song.artist, 'Karan Aujla & Gurlez Akhtar');
  assert.equal(song.creatorId, karan);
  assert.equal(song.album, 'Making Memories');
  assert.equal(song.albumId, 'MPREb_album0001');
  assert.equal(song.duration, 162);
  assert.equal(song.availability, 'public');
  assert.equal(song.artworkUrl, 'https://lh3.googleusercontent.com/red=w544-h544-l90-rj');
  assert.equal(song.artworkLargeUrls[0], 'https://lh3.googleusercontent.com/red=w1200-h1200-l90-rj');
  assert.equal(loose.artist, 'Various Artists');
  assert.equal(loose.duration, 185);
});

test('album, artist and playlist results become catalog entries', () => {
  const albums = parseSearch(shelf([item({ title: 'Making Memories', thumbnail: cover('album'), browse: { id: 'MPREb_album0001', type: ALBUM },
    columns: [[{ text: 'Álbum' }, sep, run('Karan Aujla', karan, ARTIST), sep, { text: '2023' }]] })]), 'albums').entries;
  assert.deepEqual({ ...albums[0], artworkUrls: undefined, artworkLargeUrls: undefined, thumbnailUrls: undefined, artworkUrl: undefined, thumbnailUrl: undefined }, {
    id: 'MPREb_album0001', providerId: 'youtube', kind: 'album', title: 'Making Memories', artist: 'Karan Aujla', creatorId: karan, typeLabel: 'Álbum',
    releaseYear: 2023, description: '', creditUrl: 'https://music.youtube.com/browse/MPREb_album0001',
    artworkUrls: undefined, artworkLargeUrls: undefined, thumbnailUrls: undefined, artworkUrl: undefined, thumbnailUrl: undefined,
  });
  const artists = parseSearch(shelf([item({ title: 'Karan Aujla', thumbnail: cover('karan'), browse: { id: karan, type: ARTIST },
    columns: [[{ text: 'Artista' }, sep, { text: '5,1 M de suscriptores' }]] })]), 'artists').entries;
  assert.equal(artists[0].id, karan);
  assert.equal(artists[0].name, 'Karan Aujla');
  assert.equal(artists[0].subscribers, '5,1 M de seguidores');
  const playlists = parseSearch(shelf([item({ title: 'Punjabi Hits', thumbnail: cover('list'), browse: { id: 'VLPLpunjabi0001', type: 'MUSIC_PAGE_TYPE_PLAYLIST' },
    columns: [[{ text: 'Lista' }, sep, { text: 'YouTube Music' }, sep, { text: '120 canciones' }]] })]), 'playlists').entries;
  assert.equal(playlists[0].kind, 'playlist');
  assert.equal(playlists[0].creditUrl, 'https://music.youtube.com/playlist?list=PLpunjabi0001');
});

test('an album page shares its credit and cover with its songs and leaves out unavailable ones', () => {
  const page = parseCollectionPage({ contents: { twoColumnBrowseResultsRenderer: {
    tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [{ musicResponsiveHeaderRenderer: {
      title: { runs: [{ text: 'Making Memories' }] }, straplineTextOne: { runs: [run('Karan Aujla', karan, ARTIST)] },
      subtitle: { runs: [{ text: 'Álbum' }, sep, { text: '2023' }] }, thumbnail: cover('album'),
      description: { musicDescriptionShelfRenderer: { description: { runs: [{ text: 'Segundo álbum.' }] } } },
    } }] } } } }],
    secondaryContents: { sectionListRenderer: { contents: [{ musicShelfRenderer: { contents: [
      item({ videoId: 'redEyes0001', title: 'Red Eyes', columns: [[]], fixed: '2:42' }),
      item({ videoId: 'feature0001', title: 'Feature', columns: [[run('Gurlez Akhtar', gurlez, ARTIST)]], fixed: '3:10' }),
      item({ videoId: 'blocked0001', title: 'Blocked', columns: [[]], fixed: '3:00', grey: true }),
    ] } }] } },
  } } }, 'MPREb_album0001');
  assert.equal(page.collection.title, 'Making Memories');
  assert.equal(page.collection.artist, 'Karan Aujla');
  assert.equal(page.collection.releaseYear, 2023);
  assert.equal(page.collection.description, 'Segundo álbum.');
  assert.equal(page.collection.trackCount, 2);
  assert.deepEqual(page.tracks.map(track => [track.title, track.artist, track.album, track.duration]),
    [['Red Eyes', 'Karan Aujla', 'Making Memories', 162], ['Feature', 'Gurlez Akhtar', 'Making Memories', 190]]);
  assert.equal(page.tracks[0].artworkUrl, 'https://lh3.googleusercontent.com/album=w544-h544-l90-rj');
});

test('an artist page gives its top songs, the playlist with all of them, albums and related artists', () => {
  const card = (title, subtitle, id, pageType) => ({ musicTwoRowItemRenderer: { title: { runs: [{ text: title }] }, subtitle: { runs: [{ text: subtitle }] },
    navigationEndpoint: run('', id, pageType).navigationEndpoint, thumbnailRenderer: cover(title) } });
  const page = parseArtistPage({
    header: { musicImmersiveHeaderRenderer: { title: { runs: [{ text: 'Karan Aujla' }] }, description: { runs: [{ text: 'Cantante punjabi.' }] },
      thumbnail: cover('karan'), subscriptionButton: { subscribeButtonRenderer: { subscriberCountText: { runs: [{ text: '5,1 M' }] } } } } },
    contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [
      { musicShelfRenderer: { title: { runs: [run('Canciones', 'VLOLAK5uy_songs00001', 'MUSIC_PAGE_TYPE_PLAYLIST')] }, contents: [
        item({ videoId: 'redEyes0001', title: 'Red Eyes', thumbnail: cover('red'), columns: [[run('Karan Aujla', karan, ARTIST)], [run('Making Memories', 'MPREb_album0001', ALBUM)]] }),
      ] } },
      { musicCarouselShelfRenderer: { contents: [card('Making Memories', '2023', 'MPREb_album0001', ALBUM), card('Softly', 'Sencillo • 2023', 'MPREb_single001', ALBUM)] } },
      { musicCarouselShelfRenderer: { contents: [card('Sidhu Moose Wala', '10 M de suscriptores', 'UCsidhuMooseWala0000000c', ARTIST), card('Karan Aujla', 'Tú', karan, ARTIST)] } },
    ] } } } }] } },
  }, karan);
  assert.equal(page.creator.name, 'Karan Aujla');
  assert.equal(page.creator.bio, 'Cantante punjabi.');
  assert.equal(page.creator.subscribers, '5,1 M de seguidores');
  assert.deepEqual(page.tracks.map(track => track.id), ['youtube:redEyes0001']);
  assert.equal(page.songsBrowseId, 'VLOLAK5uy_songs00001');
  assert.deepEqual(page.albums.map(album => [album.title, album.artist, album.releaseYear]), [['Making Memories', 'Karan Aujla', 2023], ['Softly', 'Karan Aujla', 2023]]);
  assert.deepEqual(page.related.map(artist => artist.name), ['Sidhu Moose Wala']);
});

test('the radio lists each song once, including wrapped ones, with credit, album and length', () => {
  const panel = (videoId, title) => ({ playlistPanelVideoRenderer: { videoId, title: { runs: [{ text: title }] },
    longBylineText: { runs: [run('Karan Aujla', karan, ARTIST), sep, run('Making Memories', 'MPREb_album0001', ALBUM), sep, { text: '2023' }] },
    lengthText: { runs: [{ text: '3:21' }] }, thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/x/hq.jpg', width: 480 }] }, navigationEndpoint: watch(videoId) } });
  const songs = parseUpNext({ contents: { playlistPanelRenderer: { contents: [
    panel('redEyes0001', 'Red Eyes'), { playlistPanelVideoWrapperRenderer: { primaryRenderer: panel('softly00001', 'Softly') } }, panel('redEyes0001', 'Red Eyes'),
  ] } } });
  assert.deepEqual(songs.map(song => [song.externalId, song.artist, song.album, song.duration]),
    [['redEyes0001', 'Karan Aujla', 'Making Memories', 201], ['softly00001', 'Karan Aujla', 'Making Memories', 201]]);
  assert.equal(songs[0].artworkUrl, 'https://i.ytimg.com/vi/x/hq.jpg');
});

test('many songs are asked for together, and one that no longer exists does not take the others with it', async () => {
  const ids = Array.from({ length: 230 }, (_, index) => 'video' + String(index).padStart(6, '0'));
  const gone = new Set([ids[7], ids[8], ids[150]]);
  const sizes = [];
  const runs = text => ({ runs: [{ text }] });
  const fetchImpl = async (url, options) => {
    assert.equal(url, 'https://www.youtube.com/youtubei/v1/music/get_queue?prettyPrint=false');
    const { videoIds } = JSON.parse(options.body);
    sizes.push(videoIds.length);
    if (videoIds.some(id => gone.has(id))) return new Response('{}', { status: sizes.length % 2 ? 404 : 500 });
    return Response.json({ queueDatas: videoIds.map(videoId => ({ content: { playlistPanelVideoRenderer: { videoId, title: runs('Canción ' + videoId),
      longBylineText: runs('Artista'), lengthText: runs('3:00') } } })) });
  };
  const songs = await getSongs(ids, { fetchImpl });
  assert.deepEqual(songs.map(song => song.externalId), ids.filter(id => !gone.has(id)));
  assert.equal(sizes[0], 100);
  assert.ok(sizes.length < 40, String(sizes.length));
  // Without a connection it is said, and not taken for an empty answer.
  await assert.rejects(getSongs(ids, { fetchImpl: async () => { throw new TypeError('Network request failed'); } }));
});

test('requests go to the youtubei API as YouTube Music, with the shared visitor identity, and continue by token', async () => {
  resetVisitorData();
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return Response.json({ responseContext: { visitorData: 'CgtsZWFybmVkVklT%3D%3D' }, contents: {} });
  };
  await searchMusic('karan aujla', 'songs', { fetchImpl, region: 'ES' });
  await searchMusic('', 'songs', { fetchImpl, continuation: 'NEXT-PAGE' });
  await getCollectionPage('MPREb_album0001', { fetchImpl });
  assert.equal(requests[0].url, 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false');
  assert.equal(requests[0].headers['X-Youtube-Client-Name'], '67');
  assert.match(requests[0].headers['X-Goog-Visitor-Id'], /^Cg/);
  assert.deepEqual(requests[0].body.context.client.clientName, musicClient.name);
  assert.equal(requests[0].body.context.client.gl, 'ES');
  assert.equal(requests[0].body.query, 'karan aujla');
  assert.equal(requests[0].body.params, 'EgWKAQIIAQ%3D%3D');
  assert.equal(requests[0].body.isAudioOnly, true);
  assert.equal(requests[1].body.continuation, 'NEXT-PAGE');
  assert.equal(requests[1].headers['X-Goog-Visitor-Id'], 'CgtsZWFybmVkVklT%3D%3D');
  assert.equal(requests[2].url, 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false');
  assert.equal(requests[2].body.browseId, 'MPREb_album0001');
  await assert.rejects(searchMusic('x', 'songs', { fetchImpl: async () => new Response('', { status: 429 }) }), /limitando/);
  // After "too many requests" nothing is sent for a couple of minutes.
  await assert.rejects(searchMusic('x', 'songs', { fetchImpl: async () => assert.fail('no request while paused') }), /limitando.*2 min/);
  resetMusicPause();
});

test('YouTube Music songs are a catalog of their own that plays from YouTube', () => {
  assert.equal(remoteCatalogId('youtube:redEyes0001'), 'youtube');
  assert.equal(remoteCatalogId('youtube:short'), null);
  assert.equal(youtubeVideoId({ id: 'youtube:redEyes0001' }), 'redEyes0001');
  assert.equal(playsFromYouTube({ id: 'youtube:redEyes0001' }), true);
  assert.equal(playsFromYouTube({ id: 'audius:abc' }), false);
});

test('a YouTube Music song matches a MusicBrainz recording by title, credited artist and length', () => {
  const recording = { title: 'Don’t Stop Me Now (2011 Remaster)', artist: 'Queen', duration: 209 };
  assert.equal(isSameSong(recording, { title: "Don't Stop Me Now", artist: 'Queen', duration: 210 }), true);
  assert.equal(isSameSong(recording, { title: "Don't Stop Me Now", artist: 'Queen', duration: 240 }), false);
  assert.equal(isSameSong(recording, { title: "Don't Stop Me Now", artist: 'Glee Cast', duration: 209 }), false);
  assert.equal(isSameSong({ title: 'Pepas', artist: 'Farruko' }, { title: 'Pepas', artist: 'Farruko', duration: 287 }), true);
});
