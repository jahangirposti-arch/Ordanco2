import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { albumPage } from '../catalog/collectionSongs.js';
import { searchMusic } from '../services/youtubeMusic.js';
import { sameAlbum } from './listenedAlbums.js';

const lifetime = 6 * 3600_000;
const answers = results => results.map(result => result.data);

/**
 * The page of each of these albums of the history (rankedListening), in their order, or null while there is none. The songs heard say it when they know
 * it; the others, which were heard before that was written down or come from a file, are looked for by their name and their artist.
 */
export function useListenedAlbums(albums, tracksById) {
  const known = useMemo(() => albums.map(({ track }) => albumPage(tracksById.get(track.id) ?? track) ?? albumPage(track)), [albums, tracksById]);
  const found = useQueries({
    queries: albums.map((album, index) => ({
      queryKey: ['listened-album', album.key], enabled: !known[index], staleTime: lifetime, gcTime: 2 * lifetime,
      queryFn: async ({ signal }) => sameAlbum((await searchMusic(`${album.name} ${album.detail}`, 'albums', { signal })).entries, { name: album.name, artist: album.detail }),
    })),
    combine: answers,
  });
  return useMemo(() => known.map((page, index) => page ?? found[index] ?? null), [found, known]);
}
