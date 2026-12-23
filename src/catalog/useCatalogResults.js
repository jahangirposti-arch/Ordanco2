import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { browseMusic, getMusicProviderById } from './musicProvider.js';
import { withRequestTimeout } from './requestTimeout.js';

function fetchPage(request, signal) {
  const timeout = getMusicProviderById(request.providerId)?.searchTimeout ?? 12000;
  return withRequestTimeout(signal, timeout, deadline => browseMusic(request, deadline));
}

/** One list of a catalog, asked page by page: the same for a page that shows it and for a menu that only plays it. */
export function catalogQuery({ providerId = 'audius', mode = 'songs', query = '', entityId }) {
  return {
    queryKey: ['music-catalog', providerId, mode, query, entityId],
    queryFn: ({ pageParam, signal }) => fetchPage({ providerId, mode, query, entityId, offset: pageParam }, signal),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
    gcTime: query && mode !== 'genre' ? 120000 : undefined,
  };
}

export function useCatalogResults({ providerId = 'audius', mode = 'songs', query = '', entityId, enabled = true }) {
  const request = useInfiniteQuery({ ...catalogQuery({ providerId, mode, query, entityId }), enabled });
  const pages = request.data?.pages;
  const entries = useMemo(() => {
    if (!pages?.length) return [];
    if (pages[0].tracks) return uniqueRecordings(pages.flatMap(page => page.tracks));
    const items = pages.flatMap(page => page.creators ?? page.collections);
    return [...new Map(items.map(entry => [entry.id, entry])).values()];
  }, [pages]);
  return { request, entries };
}
