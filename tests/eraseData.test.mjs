import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// A device in memory: what the app stores by name, its files, its library and its pictures.
const device = { rows: new Map(), secrets: new Map(), files: new Set(), library: [], pictures: 0, broken: '' };
globalThis.eraseTestDevice = device;
const nativeModules = {
  '@react-native-async-storage/async-storage': `const { rows } = globalThis.eraseTestDevice;
    export default {
      getItem: async key => rows.get(key) ?? null,
      setItem: async (key, value) => { rows.set(key, value); },
      removeItem: async key => { rows.delete(key); },
      getAllKeys: async () => [...rows.keys()],
      multiRemove: async keys => { keys.forEach(key => rows.delete(key)); },
    };`,
  'expo-image': `export const Image = {
    clearMemoryCache: async () => true,
    clearDiskCache: async () => { globalThis.eraseTestDevice.pictures = 0; return true; },
  };`,
  'expo-file-system/legacy': `const device = globalThis.eraseTestDevice;
    export const documentDirectory = 'file:///documents/';
    export const cacheDirectory = 'file:///cache/';
    export const readDirectoryAsync = async uri => [...new Set([...device.files].filter(file => file.startsWith(uri)).map(file => file.slice(uri.length).split('/')[0]))];
    export const deleteAsync = async uri => {
      if (device.broken && uri.includes(device.broken)) throw new Error('busy');
      for (const file of device.files) if (file === uri || file.startsWith(uri.endsWith('/') ? uri : uri + '/')) device.files.delete(file);
    };`,
  'expo-file-system': 'export class Directory {} export class File {} export const FileMode = {};',
  'expo-document-picker': 'export const getDocumentAsync = async () => ({ canceled: true });',
  './createLibraryId.js': "export const createLibraryId = () => 'id';",
  'expo-network': "export const getNetworkStateAsync = async () => ({ type: 'WIFI' }); export const getIpAddressAsync = async () => '10.0.0.2';",
  'react-native': "export const Platform = { OS: 'ios' };",
  // The keychain, where only the key shared with the computer is.
  expo: `const { secrets } = globalThis.eraseTestDevice;
    export const requireOptionalNativeModule = name => (name === 'ExpoSecureStore' ? {
      AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
      getValueWithKeyAsync: async key => secrets.get(key) ?? null,
      setValueWithKeyAsync: async (value, key) => { secrets.set(key, value); },
      deleteValueWithKeyAsync: async key => { secrets.delete(key); },
    } : null);`,
  '../library/deviceLibrary.js': `const { library } = globalThis.eraseTestDevice;
    export const saveDeviceLibrary = async next => { library.push(['save', next]); };
    export const clearDeviceCatalogCache = async () => { library.push(['forget']); };`,
  '../../package.json': "export const version = '1.0.0';",
};
const hooks = registerHooks({ resolve(specifier, context, next) {
  return Object.hasOwn(nativeModules, specifier)
    ? { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true } : next(specifier, context);
} });
// Nothing here goes online: whoever tries is told that there is no connection.
globalThis.fetch = async () => { throw new TypeError('offline'); };
const { QueryClient } = await import('@tanstack/react-query');
const { eraseDeviceData } = await import('../src/app/eraseData.js');
const { initialLibrary } = await import('../src/library/listeningLibrary.js');
const { rememberYouTubeTracks } = await import('../src/catalog/providers/youtubeMusic.js');
hooks.deregister();

const kept = ['folio-library-v1', 'folio.playback.v1', 'folio.query-cache.v1', 'folio.youtube.tracks.v1', 'folio.youtube.links.v1',
  'folio.auto.v1.weekly', 'ondarco.import.v1'];

function fill() {
  device.rows.clear();
  for (const key of kept) device.rows.set(key, '["privado"]');
  device.rows.set('another-library', 'not ours');
  device.secrets.set('ondarco.sync.key', 'secreto');
  device.files = new Set();
  for (const file of ['documents/music/a.mp3', 'documents/music/artwork/a.mp3.jpg', 'documents/covers/profile-1.jpg', 'documents/SQLite/velason-library.db',
    'cache/DocumentPicker/1/song.mp3', 'cache/Ondarco-biblioteca-2026-12-24.json', 'cache/song-list', 'cache/ExponentAsset-1.ttf']) device.files.add('file:///' + file);
  device.library.length = 0;
  device.pictures = 12;
  device.broken = '';
}

test('erasing everything leaves nothing of the listener on the device, and nothing of others is touched', async () => {
  fill();
  const client = new QueryClient();
  client.setQueryData(['ytm-home', 'all'], { shelves: [] });
  // A song just shown is written down two seconds later: by then it must have been let go.
  rememberYouTubeTracks([{ id: 'youtube:abcdefghijk', videoId: 'abcdefghijk', title: 'Una canción', artist: 'Alguien' }]);
  assert.equal(await eraseDeviceData(client), true);
  assert.deepEqual(kept.filter(key => device.rows.has(key)), []);
  assert.equal(device.rows.get('another-library'), 'not ours');
  assert.equal(device.secrets.size, 0);
  // The database is emptied by the library itself, and the typefaces in the cache belong to the app.
  assert.deepEqual([...device.files].sort(), ['file:///cache/ExponentAsset-1.ttf', 'file:///documents/SQLite/velason-library.db']);
  assert.deepEqual(device.library, [['save', initialLibrary], ['forget']], 'first the library, then what the catalogues remember');
  assert.equal(device.pictures, 0);
  assert.equal(client.getQueryCache().getAll().length, 0);
  await new Promise(resolve => setTimeout(resolve, 2300));
  assert.equal(device.rows.get('folio.youtube.tracks.v1'), undefined);
});

test('a part that cannot be erased is told, the others are erased, and it can be asked again', async () => {
  fill();
  device.broken = 'covers';
  assert.equal(await eraseDeviceData(new QueryClient()), false);
  assert.deepEqual(kept.filter(key => device.rows.has(key)), []);
  assert.equal(device.pictures, 0);
  device.broken = '';
  assert.equal(await eraseDeviceData(new QueryClient()), true);
  assert.ok(![...device.files].some(file => file.includes('covers')));
});
