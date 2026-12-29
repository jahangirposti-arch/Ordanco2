import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { getMusicProviderById } from '../catalog/musicProvider.js';
import { searchMusic } from '../services/youtubeMusic.js';
import { nameKey } from './listeningStats.js';
import { artistRequest, findArtist, picturedArtists } from './topArtists.js';

const lifetime = 6 * 3600_000;
// One that got no answer is asked for again while the page is open, a few times.
const again = 30_000;
const attempts = 6;

const answers = results => results.map(result => result.data);

/** Each artist is asked for on its own: one that fails, or that nobody has, takes nothing from the others. */
export function artistQuery(artist) {
  const request = artistRequest(artist);
  return {
    queryKey: ['listened-artist', request.id ?? nameKey(request.name)],
    staleTime: lifetime, gcTime: 2 * lifetime,
    refetchInterval: query => (query.state.status === 'error' && query.state.errorUpdateCount < attempts ? again : false),
    queryFn: ({ signal }) => findArtist(request, {
      getArtist: (providerId, id) => getMusicProviderById(providerId).getArtist(id, signal),
      searchArtists: async name => (await searchMusic(name, 'artists', { signal })).entries,
    }),
  };
}

/** The first `count` artists of the listener, each with its portrait and the page it opens (picturedArtists). */
export function useTopArtists({ summary, followed, count }) {
  const artists = useMemo(() => summary.topArtists.slice(0, count), [summary.topArtists, count]);
  const found = useQueries({ queries: artists.map(artistQuery), combine: answers });
  return useMemo(() => picturedArtists(artists, found, followed), [artists, found, followed]);
}
