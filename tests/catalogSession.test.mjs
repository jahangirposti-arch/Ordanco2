import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

test('a connected network permits catalog requests when the OS probe is blocked and refreshes on recovery', async () => {
  const mocks = {
    react: 'export const useEffect = effect => { globalThis.catalogTest.cleanup = effect(); }; export const useMemo = fn => fn();',
    'react-native': 'export const AppState = { addEventListener: () => ({ remove() {} }) };',
    'expo-network': `export const getNetworkStateAsync = async () => ({isConnected:true, isInternetReachable:false});
      export const addNetworkStateListener = cb => { globalThis.catalogTest.notify = cb; return {remove() {}}; };`,
    '@tanstack/react-query': `export const onlineManager = {setOnline: value => globalThis.catalogTest.online.push(value)};
      export const focusManager = {}; export const useQuery = () => ({});`,
    './musicProvider.js': 'export const audiusProvider = {}; export const getRemoteTracks = async () => [];',
    '../library/listeningLibrary.js': 'export const hydrateLibrary = () => {}; export const isYouTubeArtistId = () => false; export const isYouTubeCollectionId = () => false;',
    './providers/youtubeMusic.js': 'export const youtubeMusicProvider = {};',
  };
  const hooks = registerHooks({resolve(specifier, context, next) {
    return Object.hasOwn(mocks, specifier)
      ? {url: 'data:text/javascript,' + encodeURIComponent(mocks[specifier]), shortCircuit: true}
      : next(specifier, context);
  }});
  globalThis.catalogTest = {online: []};
  let refreshes = 0;
  try {
    const { useCatalogConnection } = await import('../src/catalog/catalogSession.js');
    useCatalogConnection({invalidateQueries: () => { refreshes++; }});
    await Promise.resolve();
    assert.deepEqual(globalThis.catalogTest.online, [true]);
    globalThis.catalogTest.notify({isConnected:false, isInternetReachable:false});
    globalThis.catalogTest.notify({isConnected:true, isInternetReachable:true});
    assert.deepEqual(globalThis.catalogTest.online, [true, false, true]);
    assert.equal(refreshes, 1);
    globalThis.catalogTest.cleanup();
  } finally {
    hooks.deregister();
    delete globalThis.catalogTest;
  }
});
