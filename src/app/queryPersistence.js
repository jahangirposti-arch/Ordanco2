import AsyncStorage from '@react-native-async-storage/async-storage';
import { dehydrate, hydrate } from '@tanstack/react-query';
import { albumCoverQuery } from '../services/albumCover.js';
import { albumGenreQuery, songFactsQuery } from '../services/deezerService.js';
import { songRecordQuery } from '../services/recordingCredits.js';
import { lyricsQuery } from '../services/syncedLyrics.js';

/**
 * Keeps on the device what YouTube Music already answered: Home, its pages, the listener's artists, recent searches,
 * lyrics and the records of the songs. Opening the app shows them at once and, while they are fresh, asks YouTube nothing; older ones are
 * shown while they refresh. Copies older than six hours are dropped.
 */
const storageKey = 'folio.query-cache.v1';
const maxAge = 6 * 3600_000;
// AsyncStorage rows above ~2 MB fail on Android.
const maxSize = 1_500_000;
const saveDelay = 3000;
const kept = new Set(['ytm-home', 'ytm-releases', 'ytm-charts', 'ytm-moods', 'ytm-browse',
  'youtube-home-artists', 'youtube-home-radio', 'youtube-home-because', 'listened-artist', 'listened-album', 'music-catalog', lyricsQuery, albumGenreQuery, albumCoverQuery, songFactsQuery, songRecordQuery]);

const fresh = (query, now) => now - query.state.dataUpdatedAt < maxAge;

/** Put the kept answers back into the query cache. */
export async function restoreQueries(client) {
  try {
    const saved = JSON.parse(await AsyncStorage.getItem(storageKey) ?? 'null');
    if (!saved?.state?.queries) return;
    const now = Date.now();
    hydrate(client, { ...saved.state, queries: saved.state.queries.filter(query => fresh(query, now)) });
  } catch {
    // A damaged copy only means Home loads from YouTube once.
  }
}

/** Save the kept answers a few seconds after each new one; returns the function that stops it. */
export function keepQueries(client) {
  let timer = null;
  const save = () => {
    timer = null;
    const now = Date.now();
    const state = dehydrate(client, {
      shouldDehydrateQuery: query => query.state.status === 'success' && kept.has(query.queryKey[0]) && fresh(query, now),
    });
    let text = JSON.stringify(state);
    // Searches go first when the copy is too large; Home is what matters on opening.
    if (text.length > maxSize) text = JSON.stringify({ ...state, queries: state.queries.filter(query => query.queryKey[0] !== 'music-catalog') });
    if (text.length > maxSize) return;
    AsyncStorage.setItem(storageKey, '{"state":' + text + '}').catch(() => {});
  };
  const unsubscribe = client.getQueryCache().subscribe(event => {
    if (timer || event.type !== 'updated' || event.action?.type !== 'success' || !kept.has(event.query.queryKey[0])) return;
    timer = setTimeout(save, saveDelay);
  });
  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}
