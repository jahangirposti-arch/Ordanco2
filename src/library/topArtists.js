import { artistCatalog, nameKey } from './listeningStats.js';

/** @typedef {import('./listeningStats.js').ListenedArtist} ListenedArtist */
/** @typedef {{id: string, name: string, providerId?: string, kind?: string, mbid?: string, artworkUrl?: string}} CatalogArtist */
/** @typedef {{name: string, id?: string, providerId?: string}} ArtistRequest */

/**
 * What is asked of the catalogs about an artist of the history: the page its id belongs to. A name alone, which is what a
 * file and MusicBrainz give, is looked for.
 * @param {ListenedArtist} artist
 * @returns {ArtistRequest}
 */
export function artistRequest({ id, name }) {
  const providerId = id ? artistCatalog({ id }) : '';
  return providerId === 'youtube' || providerId === 'audius' ? { name, id, providerId } : { name };
}

/** @param {any} error */
const isGone = error => error?.status === 400 || error?.status === 404;

/**
 * The artist a catalog has for a request, or null. A page that is no longer there is looked for by the name too; without
 * an answer (no connection, too many requests) it fails, so that it is asked again and not taken for one nobody has.
 * @param {ArtistRequest} request
 * @param {{getArtist: (providerId: string, id: string) => Promise<CatalogArtist | null>, searchArtists: (name: string) => Promise<CatalogArtist[]>}} catalogs
 * @returns {Promise<CatalogArtist | null>}
 */
export async function findArtist({ name, id, providerId }, { getArtist, searchArtists }) {
  const own = id && providerId ? await getArtist(providerId, id).catch(error => {
    if (isGone(error)) return null;
    throw error;
  }) : null;
  return own ?? (await searchArtists(name)).find(artist => nameKey(artist.name) === nameKey(name)) ?? null;
}

/**
 * The artists of the history as they are shown: with the portrait and the page that was `found` for each one, in the same
 * order, or those they are followed with until then. `unlisted` is one without a page anywhere: only its name is known.
 * @param {ListenedArtist[]} artists @param {(CatalogArtist | null | undefined)[]} found @param {CatalogArtist[]} followed
 */
export function picturedArtists(artists, found, followed) {
  return artists.map((artist, at) => {
    const { name, seconds, plays } = artist;
    const { id, providerId } = artistRequest(artist);
    const match = found[at] ?? followed.find(entry => (id ? entry.id === id : nameKey(entry.name) === nameKey(name)));
    const page = match ?? (id ? { ...artist, providerId } : artist);
    return { ...page, name: page.name || name, seconds, plays, key: artist.id ?? 'local:' + name, unlisted: !page.id };
  });
}
