import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { albumGenreQuery, getDeezerAlbumGenre } from '../services/deezerService.js';
import { albumLetters, saysItself } from '../theme/albumLetters.js';

// How long a title waits to know what the album is before it is written without knowing it.
const patience = 1200;

/**
 * The letters of the title of an album. When the title does not say what the album is about, they wait for its genre and its songs (`ready`
 * says these are all there); once they have been seen they do not change.
 * @param {{ title: string, artist?: string, year?: number | null, songs?: string[], ready?: boolean, own?: boolean }} album `own` is one from the files of the listener, which is not looked up.
 */
export function useAlbumLetters({ title, artist, year, songs, ready = true, own = false }) {
  const [late, setLate] = useState(false);
  const [kept, setKept] = useState(/** @type {{ of: string, letters: { face: string, cut: string } | null } | null} */ (null));
  const of = `${artist ?? ''}/${title}`;
  const sure = useMemo(() => saysItself({ title, artist }), [artist, title]);
  const asks = !sure && !own && Boolean(artist);
  const genre = useQuery({ queryKey: [albumGenreQuery, artist, title], enabled: asks, queryFn: ({ signal }) => getDeezerAlbumGenre({ title, artist }, { signal }),
    staleTime: Infinity, gcTime: 24 * 3600_000, retry: 0 });
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), patience);
    return () => clearTimeout(timer);
  }, []);
  const settled = sure || late || (ready && (!asks || !genre.isPending));
  const now = useMemo(() => albumLetters(sure ? { title, artist } : { title, artist, genre: genre.data, year, songs }), [artist, genre.data, songs, sure, title, year]);
  if (settled && kept?.of !== of) setKept({ of, letters: now });
  return { letters: kept?.of === of ? kept.letters : now, waiting: !settled && kept?.of !== of };
}
