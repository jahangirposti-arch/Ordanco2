import { isYouTubeArtistId } from './listeningLibrary.js';
import { nameKey } from './listeningStats.js';

/** @typedef {{ id?: string, name: string, plays?: number }} HomeSeed */

/**
 * The artists Inicio is made of: those most listened to and, until there are enough of them, the ones that are followed and the ones picked in
 * the welcome that are still waiting for their page. So it has music for someone who has not played anything yet.
 * @param {{ topArtists: { id?: string, name: string, plays: number }[], followed: import('./listeningLibrary.js').ArtistProfile[], tastes: string[] }} known
 * @param {number} count @returns {HomeSeed[]}
 */
export function homeSeeds({ topArtists, followed, tastes }, count) {
  const listened = topArtists.map(({ id, name, plays }) => ({ id, name, plays }));
  const liked = followed.filter(artist => isYouTubeArtistId(artist.id)).map(({ id, name }) => ({ id, name: name ?? '' }));
  const names = new Set();
  return [...listened, ...liked, ...tastes.map(name => ({ name }))].filter(({ name }) => {
    const key = nameKey(name);
    if (!key || names.has(key)) return false;
    names.add(key);
    return true;
  }).slice(0, count);
}

/** Take one entry from each list in turn, so no single artist fills a shelf. @template T @param {T[][]} lists @param {number} limit @returns {T[]} */
export function interleave(lists, limit) {
  /** @type {T[]} */
  const result = [];
  for (let round = 0; result.length < limit && lists.some(list => list.length > round); round++) {
    for (const list of lists) if (list[round] && result.length < limit) result.push(list[round]);
  }
  return result;
}
