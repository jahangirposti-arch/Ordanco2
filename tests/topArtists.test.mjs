import assert from 'node:assert/strict';
import test from 'node:test';
import { artistCatalog } from '../src/library/listeningStats.js';
import { artistRequest, findArtist, picturedArtists } from '../src/library/topArtists.js';

const channel = number => 'UCartist' + String(number).padStart(16, '0');
const heard = (name, id, more) => ({ name, id, seconds: 120, plays: 2, ...more });
const page = (id, name) => ({ id, name, providerId: 'youtube', artworkUrl: 'https://lh3.googleusercontent.com/' + id });
const refused = status => Object.assign(new Error('No'), { status });

test('the id of an artist says which catalog has the page', () => {
  assert.equal(artistCatalog({ id: channel(1) }), 'youtube');
  assert.equal(artistCatalog({ id: 'eAZl3' }), 'audius');
  assert.equal(artistCatalog({ id: 'musicbrainz:artist:1' }), 'musicbrainz');
  // What it says of itself wins: the artists of the device have ids of their own.
  assert.equal(artistCatalog({ id: 'eAZl3', providerId: 'local' }), 'local');
  assert.deepEqual(artistRequest(heard('Coldplay', channel(7))), { name: 'Coldplay', id: channel(7), providerId: 'youtube' });
  assert.deepEqual(artistRequest(heard('Queen', 'musicbrainz:artist:1')), { name: 'Queen' });
  assert.deepEqual(artistRequest(heard('Queen')), { name: 'Queen' });
});

test('an artist is found by the id, by the name when only that is known, and by the name when the page is gone', async () => {
  const asked = [];
  const catalogs = {
    getArtist: async (providerId, id) => { asked.push([providerId, id]); if (id === channel(9)) throw refused(404); return page(id, 'Coldplay'); },
    searchArtists: async name => { asked.push(name); return [page(channel(20), name + ' Tribute'), page(channel(21), 'Róisín')]; },
  };
  assert.equal((await findArtist(artistRequest(heard('Coldplay', channel(7))), catalogs)).id, channel(7));
  // One request is enough.
  assert.deepEqual(asked.splice(0), [['youtube', channel(7)]]);
  assert.equal((await findArtist({ name: 'roisin' }, catalogs)).id, channel(21));
  assert.equal((await findArtist({ name: 'Róisín', id: channel(9), providerId: 'youtube' }, catalogs)).id, channel(21));
  assert.equal(await findArtist({ name: 'Yo' }, catalogs), null);
});

test('without an answer an artist is not taken for one that nobody has', async () => {
  const getArtist = async () => { throw refused(429); };
  await assert.rejects(findArtist({ name: 'Coldplay', id: channel(7), providerId: 'youtube' }, { getArtist, searchArtists: async () => [] }), { status: 429 });
});

test('every artist opens its own page, whether or not its portrait has arrived', () => {
  const artists = Array.from({ length: 10 }, (_, at) => heard('Artista ' + at, channel(at)));
  const shown = picturedArtists(artists, artists.map(({ id, name }, at) => (at < 6 ? page(id, name) : undefined)), []);
  assert.deepEqual(shown.map(artist => [artist.id, artist.providerId, artist.unlisted]), artists.map(({ id }) => [id, 'youtube', false]));
  assert.equal(shown.filter(artist => artist.artworkUrl).length, 6);
  assert.deepEqual([shown[9].seconds, shown[9].plays, shown[9].key], [120, 2, channel(9)]);
});

test('one known only by its name takes the page found for it, or the one it is followed with; without any it is unlisted', () => {
  const artists = [heard('Beyoncé'), heard('Rosalia'), heard('Yo'), heard('Queen', 'musicbrainz:artist:1', { kind: 'mb-artist', mbid: '1' })];
  const [found, followed, unlisted, known] = picturedArtists(artists, [page(channel(1), 'Beyoncé'), null, null, null], [page(channel(2), 'ROSALÍA')]);
  assert.deepEqual([found.id, found.unlisted, found.key], [channel(1), false, 'local:Beyoncé']);
  assert.deepEqual([followed.id, followed.name], [channel(2), 'ROSALÍA']);
  assert.deepEqual([unlisted.id, unlisted.unlisted, unlisted.name], [undefined, true, 'Yo']);
  assert.deepEqual([known.kind, known.mbid, known.unlisted], ['mb-artist', '1', false]);
  // Found in the catalog, it opens that page: the one of MusicBrainz has no songs to play.
  assert.equal(picturedArtists(artists.slice(3), [page(channel(3), 'Queen')], [])[0].kind, undefined);
});
