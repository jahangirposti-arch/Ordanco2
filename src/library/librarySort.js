import { recordingIndex } from '../playback/recordingIdentity.js';

const byName = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/** Songs, playlists and files are kept as they were added, the oldest first; the library shows the last one first. */
export const lastAddedFirst = items => [...items].reverse();

/** How many times a song has been played, as the listening history counts it, whichever catalog it was played from. */
export function playCounts(history) {
  const index = recordingIndex(history.map(entry => entry.track));
  const plays = new Map(history.map(entry => [entry.track, entry.plays]));
  return track => plays.get(index.find(track)) ?? 0;
}

/**
 * The order of a section of Biblioteca. `items` come with the last added first, which is 'recent'; 'alpha' goes by name,
 * and 'plays', with `playsOf`, by how much each song has been played. Equals keep the recent order.
 */
export function sortLibrary(items, sort, playsOf) {
  if (sort === 'alpha') return [...items].sort((a, b) => byName.compare(a.title ?? a.name ?? '', b.title ?? b.name ?? ''));
  if (sort !== 'plays' || !playsOf) return items;
  return items.map(item => ({ item, plays: playsOf(item) })).sort((a, b) => b.plays - a.plays).map(entry => entry.item);
}
