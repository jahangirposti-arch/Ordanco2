import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listeningSeeds } from '../library/recommendations.js';
import { searchKey } from './localSearch.js';
import { audiusProvider, browseMusic } from './musicProvider.js';
import { withRequestTimeout } from './requestTimeout.js';

const catalogGenre = new Map(audiusProvider.genres.map(genre => [searchKey(genre), genre]));
const noTracks = [];

async function loadPersonalTracks({ artists, genre }, signal) {
  const requests = artists.flatMap(({ name, creatorId, providerId }) => {
    // Songs from the artists you listen to, on YouTube Music and Audius.
    const providers = ['youtube', 'audius'];
    return providers.map(id => creatorId && providerId === id
      ? { providerId: id, mode: 'creator', entityId: creatorId }
      : { providerId: id, query: name });
  });
  const audiusGenre = catalogGenre.get(genre);
  if (audiusGenre) requests.push({ providerId: 'audius', mode: 'genre', query: audiusGenre });

  const pages = await Promise.allSettled(requests.map(request =>
    withRequestTimeout(signal, 7000, deadline => browseMusic(request, deadline))));
  if (pages.length && pages.every(page => page.status === 'rejected')) throw pages[0].reason;
  return pages.flatMap(page => page.status === 'fulfilled' ? page.value.tracks ?? [] : []);
}

export function usePersonalTracks(library, enabled) {
  const { history, preferences } = library;
  const seeds = useMemo(() => listeningSeeds({ history, preferences }), [history, preferences]);
  const query = useQuery({
    queryKey: ['personal-music', seeds],
    queryFn: ({ signal }) => loadPersonalTracks(seeds, signal),
    enabled: enabled && preferences.historyEnabled && Boolean(seeds.artists.length || seeds.genre),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  return preferences.historyEnabled ? query.data ?? noTracks : noTracks;
}
