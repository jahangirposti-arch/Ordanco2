import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// AsyncStorage, in memory, shared with the test through globalThis.
globalThis.storedRows = new Map();
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return { url: 'data:text/javascript,' + encodeURIComponent(`export default {
        getItem: async key => globalThis.storedRows.get(key) ?? null,
        setItem: async (key, value) => { globalThis.storedRows.set(key, value); },
      };`), shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { QueryClient } = await import('@tanstack/react-query');
const { keepQueries, restoreQueries } = await import('../src/app/queryPersistence.js');
const { lyricsQuery } = await import('../src/services/syncedLyrics.js');
hooks.deregister();

test('Home, recent searches and lyrics are kept on the device and read back; other queries and old copies are not', async () => {
  const client = new QueryClient();
  const stop = keepQueries(client);
  client.setQueryData(['ytm-home', 'all'], { shelves: [{ title: 'Selección rápida' }] });
  client.setQueryData(['music-catalog', 'youtube', 'songs', 'karan aujla'], { pages: [{ tracks: [] }], pageParams: [0] });
  client.setQueryData([lyricsQuery, 'youtube:abc'], { lines: [], plain: 'Una letra' });
  client.setQueryData(['saved-tracks', ['a']], ['private']);
  await new Promise(resolve => setTimeout(resolve, 3200));
  stop();
  const saved = globalThis.storedRows.get('folio.query-cache.v1');
  assert.match(saved, /Selección rápida/);
  assert.match(saved, /karan aujla/);
  assert.match(saved, /Una letra/);
  assert.doesNotMatch(saved, /private/);

  const opened = new QueryClient();
  await restoreQueries(opened);
  assert.deepEqual(opened.getQueryData(['ytm-home', 'all']), { shelves: [{ title: 'Selección rápida' }] });

  // A copy older than six hours is not shown.
  const old = JSON.parse(saved);
  old.state.queries.forEach(query => { query.state.dataUpdatedAt -= 7 * 3600_000; });
  globalThis.storedRows.set('folio.query-cache.v1', JSON.stringify(old));
  const later = new QueryClient();
  await restoreQueries(later);
  assert.equal(later.getQueryData(['ytm-home', 'all']), undefined);
});
