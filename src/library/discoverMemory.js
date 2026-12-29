import AsyncStorage from '@react-native-async-storage/async-storage';

// "Borrar todos mis datos" finds it by how it starts (eraseData.js).
const storageKey = 'folio.discover.v1';
// Of the songs that came out long ago, one does not mind hearing again.
const most = 900;

/** @typedef {{ seen: string[], taught: boolean }} Memory the songs that have come out in Descubrir, the last one at the end, and whether the listener knows how it goes */

/** @returns {Promise<Memory>} */
export async function readDiscoverMemory() {
  try {
    const kept = JSON.parse(await AsyncStorage.getItem(storageKey) ?? '{}');
    return { seen: Array.isArray(kept?.seen) ? kept.seen.filter(id => typeof id === 'string') : [], taught: kept?.taught === true };
  } catch {
    return { seen: [], taught: false };
  }
}

/** @param {Memory} memory */
export function keepDiscoverMemory({ seen, taught }) {
  AsyncStorage.setItem(storageKey, JSON.stringify({ seen: seen.slice(-most), taught })).catch(() => {});
}
