import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { albumCoverQuery, findAlbumCover, lacksAlbumCover } from '../services/albumCover.js';

const covered = track => ({
  queryKey: [albumCoverQuery, track?.id], enabled: lacksAlbumCover(track), queryFn: ({ signal }) => findAlbumCover(track, { signal }),
  staleTime: Infinity, gcTime: 24 * 3600_000, retry: 0,
});

/**
 * What sounds, with the cover of its record when the catalogue only gave a still of its video: in the window of a computer the covers are
 * large, up to all of it, and a still is small and has bands or names over it. The one of the `next` song is ready before it sounds.
 */
export function useAlbumCover(track, next) {
  const { data: cover } = useQuery(covered(track));
  useQuery(covered(next));
  return useMemo(() => (track && cover && lacksAlbumCover(track) ? { ...track, ...cover } : track), [cover, track]);
}
