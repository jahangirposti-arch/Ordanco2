import assert from 'node:assert/strict';
import test from 'node:test';
import { findAlbumCover, lacksAlbumCover } from '../src/services/albumCover.js';

const still = 'https://i.ytimg.com/vi/abcdefghijk/hq720.jpg';
const cover = name => ({ musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: `https://lh3.googleusercontent.com/${name}=w120-h120-l90-rj`, width: 120, height: 120 }] } } });
const row = (videoId, title, artist, picture, length = '3:45') => ({ musicResponsiveListItemRenderer: {
  thumbnail: picture ? cover(picture) : { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: still, width: 400, height: 225 }] } } },
  flexColumns: [
    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: title, navigationEndpoint: { watchEndpoint: { videoId, watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: 'MUSIC_VIDEO_TYPE_ATV' } } } } }] } } },
    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: artist }, { text: ' • ' }, { text: length }] } } },
  ],
  playlistItemData: { videoId },
} });
/** A catalogue that gives these rows, and what it was asked. */
function catalogue(rows) {
  const asked = [];
  return { asked, fetchImpl: async (_url, options) => {
    asked.push(JSON.parse(options.body).query);
    return Response.json({ contents: { sectionListRenderer: { contents: [{ musicShelfRenderer: { contents: rows } }] } } });
  } };
}

test('only a song with a still of its video looks for the cover of its record', () => {
  const song = { title: 'Take On Me', artist: 'a-ha', artworkUrl: still };
  assert.equal(lacksAlbumCover(song), true);
  assert.equal(lacksAlbumCover({ ...song, artworkUrl: 'https://lh3.googleusercontent.com/x=w544-h544-l90-rj' }), false);
  assert.equal(lacksAlbumCover({ ...song, kind: 'station' }), false);
  assert.equal(lacksAlbumCover({ ...song, live: true }), false);
  assert.equal(lacksAlbumCover({ ...song, artist: undefined }), false);
  assert.equal(lacksAlbumCover(null), false);
});

test('the cover is the one of the same song by the same artist, whatever its video lasts or its title adds', async () => {
  const { asked, fetchImpl } = catalogue([row('wrongartist', 'Sometimes', 'Otro Grupo', 'otro'), row('sometimes01', 'Sometimes', 'Erasure', 'circus')]);
  const found = await findAlbumCover({ title: 'Erasure - Sometimes (Official 4K Video)', artist: 'Erasure', artworkUrl: still, duration: 301 }, { fetchImpl });
  assert.deepEqual(asked, ['Sometimes Erasure']);
  assert.match(found.artworkUrl, /\/circus=/);
  assert.ok(found.artworkLargeUrls.length && !('title' in found) && !('id' in found));
});

test('a live take and the studio one never lend their covers to each other, and another still is no cover', async () => {
  const rows = [row('livetake001', 'Sometimes (Live)', 'Erasure', 'live'), row('stillonly01', 'Sometimes', 'Erasure', null)];
  assert.equal(await findAlbumCover({ title: 'Sometimes', artist: 'Erasure', artworkUrl: still }, catalogue(rows)), null);
  assert.match((await findAlbumCover({ title: 'Sometimes (Live)', artist: 'Erasure', artworkUrl: still }, catalogue(rows))).artworkUrl, /\/live=/);
});
