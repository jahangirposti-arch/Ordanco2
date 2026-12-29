import { getReleaseGroup } from '../services/musicBrainzService.js';
import { playlistView } from '../library/playlistView.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { catalogQuery } from './useCatalogResults.js';

/** Whether the catalogue of a song has a page for its album. */
export const hasAlbumPage = track => Boolean(track.albumId) && (track.providerId === 'youtube' || track.providerId === 'deezer');

/** The album of a song that has a page for it, as that page takes it. */
export function albumOf(track) {
  return { id: track.albumId, providerId: track.providerId, kind: 'album', title: track.album, artist: track.artist, creatorId: track.creatorId,
    artworkUrl: track.artworkUrl, artworkUrls: track.artworkUrls, artworkLargeUrls: track.artworkLargeUrls };
}

/** The page of the album of any song, or null if no catalog has it: a file of the listener's only knows its name. */
export function albumPage(track) {
  if (hasAlbumPage(track)) return albumOf(track);
  if (!track.releaseGroupId) return null;
  return { id: 'musicbrainz:release-group:' + track.releaseGroupId, mbid: track.releaseGroupId, kind: 'mb-album', title: track.album, artist: track.artist, artistId: track.artistId,
    artworkUrl: track.artworkUrl, artworkUrls: track.artworkUrls };
}

/** The songs of one of the listener's playlists that are known, in the order it shows them. */
export function playlistSongs(list, tracksById) {
  const known = uniqueRecordings(list.ids.map(id => tracksById.get(id)).filter(entry => entry?.title));
  return playlistView(known, { sort: list.sort ?? 'added' });
}

/**
 * The songs of a cover, to play or queue it from its menu without opening its page: a playlist of the listener's, a mix, or
 * an album or a playlist of a catalog, whose first page is asked for (and kept) as its own page would.
 * @param {any} entry @param {{ queryClient: import('@tanstack/react-query').QueryClient, tracksById: Map<string, any> }} sources
 * @returns {Promise<any[]>}
 */
export async function collectionSongs(entry, { queryClient, tracksById }) {
  if (Array.isArray(entry.ids)) return playlistSongs(entry, tracksById);
  if (entry.tracks?.length) return entry.tracks;
  if (entry.kind === 'mb-album') {
    const album = await queryClient.fetchQuery({ queryKey: ['mb-release-group', entry.mbid], queryFn: ({ signal }) => getReleaseGroup(entry.mbid, signal) });
    return album?.tracks ?? [];
  }
  const found = await queryClient.fetchInfiniteQuery(catalogQuery({ providerId: entry.providerId ?? 'audius', mode: 'collection', entityId: entry.id }));
  return uniqueRecordings(found.pages.flatMap(page => page.tracks ?? []));
}
