import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { albumGenreQuery, getDeezerAlbumGenre } from '../services/deezerService.js';
import { albumsThatTell, namesItself, playlistLetters } from '../theme/playlistLetters.js';

// How long a name waits to know what the songs are before it is written without knowing it.
const patience = 1200;

/** @param {import('@tanstack/react-query').UseQueryResult<number | null>[]} answers */
const together = answers => ({ genres: answers.map(({ data }) => data), asking: answers.some(({ isPending }) => isPending) });

/**
 * The letters of the name of a playlist of the listener. When it does not say what the playlist is for, they wait for the genre of some of its
 * songs; once they have been seen they only change with the name or with what is chosen for it.
 * @param {{ id: string, title: string, letters?: string | null }} list @param {{ title?: string, album?: string, artist?: string }[]} tracks
 */
export function usePlaylistLetters({ id, title, letters = null }, tracks) {
  const [late, setLate] = useState(false);
  const [kept, setKept] = useState(/** @type {{ of: string, look: { face: string, cut: string } | null } | null} */ (null));
  const of = `${id}/${letters ?? ''}/${title}`;
  const sure = useMemo(() => namesItself({ title, letters }), [letters, title]);
  const albums = useMemo(() => (sure ? [] : albumsThatTell(tracks)), [sure, tracks]);
  const { genres, asking } = useQueries({
    // The same answer that the page of each album asks for.
    queries: albums.map(album => ({ queryKey: [albumGenreQuery, album.artist, album.title], queryFn: ({ signal }) => getDeezerAlbumGenre(album, { signal }),
      staleTime: Infinity, gcTime: 24 * 3600_000, retry: 0 })),
    combine: together,
  });
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), patience);
    return () => clearTimeout(timer);
  }, []);
  const settled = sure || late || !asking;
  const now = useMemo(() => playlistLetters(sure ? { title, letters } : { title, letters, genres, songs: tracks.map(track => track.title ?? '') }), [genres, letters, sure, title, tracks]);
  if (settled && kept?.of !== of) setKept({ of, look: now });
  return { letters: kept?.of === of ? kept.look : now, waiting: !settled && kept?.of !== of };
}
