import { nameKey } from './listeningStats.js';

/** @typedef {{id: string, title: string, artist?: string, providerId?: string, kind?: string}} CatalogAlbum */

/** What an album is called without the words of its edition: "Thriller (Deluxe Edition)", "Rumours [2004 Remaster]". @param {string} title */
const plainTitle = title => nameKey(title.replace(/\s*[([][^)\]]*[)\]]\s*$/, '') || title);

/**
 * The album of a search that is the one that was heard, or null: that of its name, by its artist. The same edition goes before another one.
 * An album of the same name by somebody else is not it.
 * @param {CatalogAlbum[]} results @param {{ name: string, artist: string }} heard
 */
export function sameAlbum(results, { name, artist }) {
  const by = nameKey(artist);
  const own = results.filter(entry => {
    const other = nameKey(entry.artist);
    return !by || !other || ` ${other} `.includes(` ${by} `) || ` ${by} `.includes(` ${other} `);
  });
  return own.find(entry => nameKey(entry.title) === nameKey(name)) ?? own.find(entry => plainTitle(entry.title) === plainTitle(name)) ?? null;
}
