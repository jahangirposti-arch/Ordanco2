import { lastAddedFirst } from './librarySort.js';
import { songKey } from './songKey.js';

/**
 * What Home brings from the listener's own library, chosen without asking any catalog: it is there from the first
 * moment, and without a connection too.
 */

/** @typedef {import('./listeningLibrary.js').FolioTrack} FolioTrack */
/** @typedef {import('./listeningLibrary.js').Playlist} Playlist */

/**
 * The playlists of Home: pinned ones first, in the order Biblioteca gives them, then the last created. An empty one has
 * nothing to play yet, so it stays in Biblioteca.
 * @param {Playlist[]} lists @param {string[]} [pinned] @param {number} [limit]
 */
export function homePlaylists(lists, pinned = [], limit = 10) {
  const filled = lastAddedFirst(lists).filter(list => list.ids.length > 0);
  const first = pinned.flatMap(id => filled.find(list => list.id === id) ?? []);
  return [...first, ...filled.filter(list => !first.includes(list))].slice(0, limit);
}

/**
 * The last songs saved, leaving out those Home already shows above (`shown`). Fewer than three do not make a shelf.
 * @param {FolioTrack[]} saved in the order they were saved, the oldest first
 * @param {Iterable<string | undefined>} [shown] @param {number} [limit]
 */
export function recentlyAdded(saved, shown = [], limit = 10) {
  const above = new Set(shown);
  const songs = lastAddedFirst(saved).filter(track => track?.title && !above.has(track.id)).slice(0, limit);
  return songs.length >= 3 ? songs : [];
}

/**
 * Each song once, by its last recording heard: the one of an album and the one of its video are the same song.
 * @template {object} T
 * @param {T[]} songs the last heard first @param {object | null} [above] a song that is already shown
 * @returns {T[]}
 */
export function oncePerSong(songs, above = null) {
  const heard = new Set([songKey(above)].filter(Boolean));
  return songs.filter(song => {
    const key = songKey(song);
    if (!key) return true;
    if (heard.has(key)) return false;
    heard.add(key);
    return true;
  });
}

/**
 * One title per shelf: two genres often answer with a shelf of the same name ("Álbumes para ti"), which would read as a
 * repetition. The later one says its genre.
 * @template {{ genre: string, shelves: { title: string }[] }} G
 * @param {G[]} groups
 * @returns {{ key: string, title: string, caption?: string, shelf: G['shelves'][number] }[]}
 */
export function genreShelfTitles(groups) {
  const used = new Set();
  return groups.flatMap(({ genre, shelves }) => shelves.map((shelf, index) => {
    const title = index === 0 ? `Más ${genre.toLowerCase()} para ti` : used.has(shelf.title) ? `${shelf.title}: ${genre.toLowerCase()}` : shelf.title;
    used.add(index === 0 ? title : shelf.title);
    return { key: 'genre:' + genre + ':' + shelf.title, title, caption: index === 0 ? 'Porque es lo que más escuchas' : undefined, shelf };
  }));
}
