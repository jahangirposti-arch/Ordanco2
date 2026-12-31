import { useQuery } from '@tanstack/react-query';
import { songFactsQuery } from '../services/deezerService.js';
import { isBusy, isMusicBrainzConfigured } from '../services/musicBrainzService.js';
import { songRecordQuery } from '../services/recordingCredits.js';
import { deezerFacts } from './providers/deezer.js';
import { lookupMusicBrainz, songIdentity } from './providers/musicBrainz.js';

const day = 24 * 60 * 60_000;

/**
 * What is known of a song beyond its entry in the catalogue. `facts` come at once: its album, when it came out, its label, and the code of
 * its recording. With that code, `record` is who made it (providers/musicBrainz.js). Neither waits for the other to be shown, and
 * what one does not know the other often does.
 */
export function useSongRecord(track, ready = true) {
  const identity = ready ? songIdentity(track) : null;
  const key = identity ? JSON.stringify(identity) : null;
  const facts = useQuery({
    queryKey: [songFactsQuery, key], enabled: Boolean(key), staleTime: day, refetchOnWindowFocus: false,
    queryFn: ({ signal }) => deezerFacts(track, { signal }),
  });
  const isrc = facts.data?.isrc ?? null;
  const record = useQuery({
    queryKey: [songRecordQuery, key, isrc], enabled: Boolean(key) && !facts.isLoading && isMusicBrainzConfigured(), staleTime: day, refetchOnWindowFocus: false,
    // When the service is full it has already been asked for a good while.
    retry: (count, error) => count < 1 && !isBusy(error),
    queryFn: ({ signal }) => lookupMusicBrainz(track, signal, { isrc }),
  });
  return {
    facts: facts.data ?? null, record: record.data ?? null, wanted: Boolean(key) && isMusicBrainzConfigured(),
    looking: facts.isLoading || record.isLoading, paused: record.isPaused, failed: record.isError, retry: record.refetch,
  };
}
