import assert from 'node:assert/strict';
import test from 'node:test';
import { initialLibrary, normalizeLibrary, toggleFollowedArtist, toggleSavedAlbum } from '../src/library/listeningLibrary.js';
import { entryFromCard, parseArtistPage, parseHome, parseLyrics, parseMoods, parseShelves } from '../src/services/youtubeMusic.js';

const pageType = type => ({ browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_' + type } } });
const cover = { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/a=w226-h226-l90-rj', width: 226 }] } } };
const artistRun = (text, browseId) => ({ text, navigationEndpoint: { browseEndpoint: { browseId, ...pageType('ARTIST') } } });
const card = (title, endpoint, subtitle = []) => ({ musicTwoRowItemRenderer: { title: { runs: [{ text: title }] }, subtitle: { runs: subtitle },
  navigationEndpoint: endpoint, thumbnailRenderer: cover } });
const shelf = (title, contents) => ({ musicCarouselShelfRenderer: { header: { musicCarouselShelfBasicHeaderRenderer: { title: { runs: [{ text: title }] } } }, contents } });

const album = card('DeBÍ TiRAR MáS FOToS', { browseEndpoint: { browseId: 'MPREb_debi12345', ...pageType('ALBUM') } },
  [{ text: 'Álbum' }, { text: ' • ' }, artistRun('Bad Bunny', 'UCbadbunny000000000000aa'), { text: ' • ' }, { text: '2025' }]);
const playlist = card('Mix de novedades', { browseEndpoint: { browseId: 'VLRDTMAK5uy_lr0LWz', ...pageType('PLAYLIST') } },
  [{ text: 'Playlist' }, { text: ' • ' }, { text: 'YouTube Music' }]);
const artist = card('KAROL G', { browseEndpoint: { browseId: 'UC7n3gWRN0vQzgiOKc51aZ4w', ...pageType('ARTIST') } }, [{ text: '30 M de suscriptores' }]);
const video = card('Cairo', { watchEndpoint: { videoId: 'abcdefghijk' } }, [artistRun('KAROL G', 'UC7n3gWRN0vQzgiOKc51aZ4w'), { text: ' • ' }, { text: '2 M de visualizaciones' }]);

test('carousel cards become albums, playlists, artists and songs with the details each needs', () => {
  const [albumEntry, playlistEntry, artistEntry, songEntry] = [album, playlist, artist, video].map(item => entryFromCard(item.musicTwoRowItemRenderer));
  assert.equal(albumEntry.kind, 'album');
  assert.equal(albumEntry.id, 'MPREb_debi12345');
  assert.equal(albumEntry.artist, 'Bad Bunny');
  assert.equal(albumEntry.releaseYear, 2025);
  assert.deepEqual([playlistEntry.kind, playlistEntry.id, playlistEntry.artist], ['playlist', 'VLRDTMAK5uy_lr0LWz', 'Ondarco']);
  assert.equal(playlistEntry.creditUrl, 'https://music.youtube.com/playlist?list=RDTMAK5uy_lr0LWz');
  assert.deepEqual([artistEntry.id, artistEntry.name], ['UC7n3gWRN0vQzgiOKc51aZ4w', 'KAROL G']);
  assert.deepEqual([songEntry.id, songEntry.title, songEntry.artist], ['youtube:abcdefghijk', 'Cairo', 'KAROL G']);
  assert.ok(albumEntry.artworkUrl.includes('w544-h544'));
});

test('a page reads as titled shelves and Home adds its mood chips, without podcasts or empty shelves', () => {
  const chip = (text, params) => ({ chipCloudChipRenderer: { text: { runs: [{ text }] }, navigationEndpoint: { browseEndpoint: { browseId: 'FEmusic_home', params } } } });
  const data = { contents: [
    { chipCloudRenderer: { chips: [chip('Pódcasts', 'p1'), chip('Relax', 'r1'), chip('Fiesta', 'f1')] } },
    shelf('Últimos lanzamientos', [album, playlist, album]),
    shelf('Vacía', [{ somethingElse: {} }]),
  ] };
  const home = parseHome(data);
  assert.deepEqual(home.chips.map(item => [item.title, item.params]), [['Relax', 'r1'], ['Fiesta', 'f1']]);
  assert.equal(home.shelves.length, 1);
  assert.equal(home.shelves[0].title, 'Últimos lanzamientos');
  // The same album twice in a shelf shows once.
  assert.deepEqual(home.shelves[0].entries.map(entry => entry.kind), ['album', 'playlist']);
  assert.deepEqual(parseShelves({ contents: [] }), []);
});

test('moods and genres keep their colour and the page they open; lyrics keep their lines and source', () => {
  const moods = parseMoods({ items: [{ musicNavigationButtonRenderer: { buttonText: { runs: [{ text: 'Calma' }] }, solid: { leftStripeColor: 4288988671 },
    clickCommand: { browseEndpoint: { browseId: 'FEmusic_moods_and_genres_category', params: 'abc' } } } }] });
  assert.deepEqual({ ...moods[0] }, { title: 'Calma', color: '#A4C5FF', browseId: 'FEmusic_moods_and_genres_category', params: 'abc' });
  const lyrics = parseLyrics({ contents: { musicDescriptionShelfRenderer: { description: { runs: [{ text: 'Eh, eh\r\n\r\nOtro sunset bonito' }] },
    footer: { runs: [{ text: 'Fuente: LyricFind' }] } } } });
  assert.deepEqual({ ...lyrics }, { text: 'Eh, eh\n\nOtro sunset bonito', source: 'Fuente: LyricFind' });
  assert.equal(parseLyrics({}), null);
});

test('an artist page gives the artist radio YouTube Music plays from its Radio button', () => {
  const page = parseArtistPage({ header: { musicImmersiveHeaderRenderer: { title: { runs: [{ text: 'KAROL G' }] },
    playButton: { buttonRenderer: { navigationEndpoint: { watchEndpoint: { videoId: 'i9gxO_5vA-Q', playlistId: 'RDAOZ3HM' } } } },
    startRadioButton: { buttonRenderer: { navigationEndpoint: { watchEndpoint: { videoId: '4TSWf9fl64M', playlistId: 'RDEMZ3HM' } } } } } } }, 'UC7n3gWRN0vQzgiOKc51aZ4w');
  assert.deepEqual({ ...page.radio }, { videoId: '4TSWf9fl64M', playlistId: 'RDEMZ3HM' });
});

test('YouTube Music albums and playlists save to the library and its artists can be followed, with their details', () => {
  const albumEntry = { id: 'MPREb_debi12345', providerId: 'youtube', kind: 'album', title: 'DeBÍ TiRAR MáS FOToS', artist: 'Bad Bunny' };
  const playlistEntry = { id: 'VLRDTMAK5uy_lr0LWz', providerId: 'youtube', kind: 'playlist', title: 'Mix de novedades' };
  const artistEntry = { id: 'UC7n3gWRN0vQzgiOKc51aZ4w', providerId: 'youtube', name: 'KAROL G' };
  let library = toggleSavedAlbum(toggleSavedAlbum(initialLibrary, albumEntry), playlistEntry);
  library = toggleFollowedArtist(library, artistEntry);
  assert.deepEqual(library.savedAlbums.map(item => item.id), ['VLRDTMAK5uy_lr0LWz', 'MPREb_debi12345']);
  assert.deepEqual(library.followedArtists.map(item => item.id), ['UC7n3gWRN0vQzgiOKc51aZ4w']);
  // Restored from the device database, they keep their details.
  const restored = normalizeLibrary({ ...library }, true);
  assert.equal(restored.savedAlbums.find(item => item.id === 'MPREb_debi12345').title, 'DeBÍ TiRAR MáS FOToS');
  assert.equal(restored.followedArtists[0].name, 'KAROL G');
  // Saving again removes it, as the button does.
  assert.equal(toggleSavedAlbum(library, albumEntry).savedAlbums.length, 1);
  // Song IDs and other strings are not collections.
  assert.equal(toggleSavedAlbum(initialLibrary, { id: 'youtube:abcdefghijk' }).savedAlbums.length, 0);
});

test('album and artist song rows keep the artist alone, so the player names and links the artist', async () => {
  const { songFromItem } = await import('../src/services/youtubeMusic.js');
  const { cleanYouTubeCredit } = await import('../src/services/youtubeCredit.js');
  const column = runs => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs } } });
  // An artist's popular song: title, credit, play count and album, each in its own column with no " • " between.
  const row = { playlistItemData: { videoId: 'abcdefghijk' }, flexColumns: [
    column([{ text: 'Coleccionando Heridas' }]),
    column([artistRun('KAROL G', 'UC7n3gWRN0vQzgiOKc51aZ4w'), { text: ' y ' }, artistRun('Marco Antonio Solís', 'UCmarco000000000000000aa')]),
    column([{ text: '448 M reproducciones' }]),
    column([{ text: 'Tropicoqueta', navigationEndpoint: { browseEndpoint: { browseId: 'MPREb_tropico01', ...pageType('ALBUM') } } }]),
  ] };
  const song = songFromItem(row);
  assert.equal(song.artist, 'KAROL G y Marco Antonio Solís');
  assert.equal(song.creatorId, 'UC7n3gWRN0vQzgiOKc51aZ4w');
  assert.equal(song.album, 'Tropicoqueta');
  // Credits saved before the fix are cleaned when they are read back.
  assert.equal(cleanYouTubeCredit('Bad Bunny540 M reproducciones'), 'Bad Bunny');
  assert.equal(cleanYouTubeCredit('KAROL G2363 M reproduccionesTropicoqueta'), 'KAROL G');
  assert.equal(cleanYouTubeCredit('Bad Bunny • 1,2 M de visualizaciones'), 'Bad Bunny');
  assert.equal(cleanYouTubeCredit('half·alive'), 'half·alive');
  assert.equal(cleanYouTubeCredit('Quevedo y Elvis Crespo'), 'Quevedo y Elvis Crespo');
});
