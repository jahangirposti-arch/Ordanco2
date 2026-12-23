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
const { rememberYouTubeTracks } = await import('../src/catalog/providers/youtubeMusic.js');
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
