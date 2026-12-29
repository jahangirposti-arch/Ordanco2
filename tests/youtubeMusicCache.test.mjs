import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// The device storage holds a full cache of 800 songs, handed out only when the test lets it.
const storage = globalThis.__youtubeCacheStorage = { saved: null, release: null };
const stored = Array.from({ length: 800 }, (_, index) => ({
  id: 'youtube:old' + String(index).padStart(8, '0'), title: 'Old ' + index, artist: 'Artist',
}));
const ready = new Promise(resolve => { storage.release = resolve; });
storage.getItem = () => ready.then(() => JSON.stringify(stored));

const nativeModules = {
  '@react-native-async-storage/async-storage': `
    const storage = globalThis.__youtubeCacheStorage;
    export default {
      getItem: () => storage.getItem(),
      setItem: async (_, value) => { storage.saved = JSON.parse(value); },
    };
  `,
  'react-native': "export const Platform = { OS: 'ios' };",
};

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(nativeModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { rememberYouTubeTracks, youtubeMusicProvider } = await import('../src/catalog/providers/youtubeMusic.js');
hooks.deregister();

test('a song remembered before the stored cache loads is kept as the newest, and the cache stays within its limit', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fresh = { id: 'youtube:freshSong12', title: 'Fresh', artist: 'Artist' };
  rememberYouTubeTracks([fresh]);
  t.mock.timers.tick(2000);
  storage.release();
  for (let attempt = 0; attempt < 10 && !storage.saved; attempt++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(storage.saved.length, 800);
  assert.equal(storage.saved.at(-1).id, fresh.id);
  // The oldest stored song made room for it.
  assert.equal(storage.saved[0].id, stored[1].id);
});

test('a song known by its album is given back with that cover when a radio brings the still of its video', () => {
  const cover = 'https://lh3.googleusercontent.com/album=w544-h544-l90-rj';
  const song = { id: 'youtube:albumSong12', title: 'Una', artist: 'Artist', artworkUrl: cover, thumbnailUrl: cover };
  const still = 'https://i.ytimg.com/vi/albumSong12/hq720.jpg';
  assert.deepEqual(rememberYouTubeTracks([song]), [song]);
  const station = { id: 'radio:x', title: 'Radio' };
  const [again, other] = rememberYouTubeTracks([{ ...song, artworkUrl: still, thumbnailUrl: still }, station]);
  assert.deepEqual([again.artworkUrl, again.thumbnailUrl], [cover, cover]);
  assert.equal(other, station, 'what is not a song of YouTube goes through untouched');
  assert.equal(rememberYouTubeTracks([{ ...song, artworkUrl: still, thumbnailUrl: still }])[0].artworkUrl, cover);
});

test('the songs of a queue come from the device or all together; the ones there was no time for are not given up for lost', async t => {
  const [remembered] = rememberYouTubeTracks([{ id: 'youtube:remembered1', title: 'Recordada', artist: 'Artista' }]);
  const missing = Array.from({ length: 130 }, (_, index) => 'youtube:queue' + String(index).padStart(6, '0'));
  assert.deepEqual(await youtubeMusicProvider.recall([remembered.id, missing[0]]), [remembered]);

  const text = value => ({ runs: [{ text: value }] });
  const panel = videoId => ({ playlistPanelVideoRenderer: { videoId, title: text('Canción'), longBylineText: text('Artista'), lengthText: text('3:00') } });
  const endpoints = [];
  let connected = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { videoIds, videoId } = JSON.parse(options.body);
    endpoints.push(/v1\/([\w/]+)/.exec(url)[1]);
    if (!connected) throw new TypeError('Network request failed');
    if (videoIds) {
      // The connection goes after the first hundred. One of them is not a song of the catalogue, and another one does not exist.
      connected = videoIds.length < 100;
      return Response.json({ queueDatas: videoIds.filter(id => !['queue000003', 'queue000004'].includes(id)).map(id => ({ content: panel(id) })) });
    }
    return Response.json(videoId === 'queue000003' ? { contents: [panel(videoId)] } : {});
  });
  const songs = await youtubeMusicProvider.getTracks([remembered.id, ...missing], undefined, { all: true });
  assert.equal(songs.filter(song => song.title === 'Canción').length, 98);
  assert.equal(songs.filter(song => song.metadataPending).length, 32, 'those two and the thirty that were left');
  assert.equal(songs[0], remembered);

  connected = true;
  const rest = await youtubeMusicProvider.getTracks(missing.slice(0, 10), undefined, { all: true });
  assert.ok(rest.every(song => song.title === 'Canción'));
  assert.deepEqual(rest.map(song => song.id).sort(), missing.slice(0, 10).filter(id => id !== missing[4]).sort(), 'the one that does not exist is no longer waited for');

  // For the library, which has its details already, it goes on asking for a few and says nothing of the rest.
  endpoints.length = 0;
  assert.equal((await youtubeMusicProvider.getTracks(missing.slice(100))).length, 0);
  assert.deepEqual(endpoints, Array(12).fill('next'));
});
