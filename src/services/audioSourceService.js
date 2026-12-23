import { browseMusic, getMusicProvider, getMusicProviderById } from '../catalog/musicProvider.js';
import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { getRecording, isMbid } from './musicBrainzService.js';
import { isSameRecording } from './recordingMatch.js';

/**
 * Find real, licensed audio for a MusicBrainz recording: first the listener's own files and the
 * recordings bundled with the app, then the streaming catalogs. Returns null when nothing is the
 * same recording; a different song is never offered in its place.
 */
const catalogs = ['audius'];

function coverUrls(source, fallback) {
  return [...new Set([...(source ?? []), ...(fallback ?? [])].filter(Boolean))];
}

export function withMusicBrainzArtwork(recording, track) {
  return {
    ...track,
    musicBrainzId: recording.mbid ?? track.musicBrainzId,
    artworkUrl: track.artworkUrl ?? recording.artworkUrl,
    artworkUrls: coverUrls(track.artworkUrls ?? [track.artworkUrl], recording.artworkUrls),
    artworkLargeUrls: coverUrls(track.artworkLargeUrls, recording.artworkLargeUrls),
    thumbnailUrl: track.thumbnailUrl ?? recording.thumbnailUrl,
    thumbnailUrls: coverUrls(track.thumbnailUrls ?? [track.thumbnailUrl], recording.thumbnailUrls),
  };
}

export async function findPlayableSource(recording, { localTracks = [], candidates = [], lookupDetails = false } = {}, signal) {
  if (signal?.aborted) return null;
  const known = [...localTracks, ...candidates.filter(track => getMusicProvider(track))];
  const alreadyAvailable = known.find(track => isSameRecording(recording, track));
  if (alreadyAvailable) return withMusicBrainzArtwork(recording, alreadyAvailable);

  // Search responses may omit ISRCs. A recording lookup lets us verify an exact match when possible.
  const detail = lookupDetails && !recording.releases && isMbid(recording.mbid)
    ? await getRecording(recording.mbid, signal).catch(() => null) : null;
  if (signal?.aborted) return null;
  const identity = detail?.title ? { ...recording, ...detail } : recording;
  const localMatch = detail && known.find(track => isSameRecording(identity, track));
  if (localMatch) return withMusicBrainzArtwork(identity, localMatch);
  const query = [identity.title, identity.primaryArtist ?? identity.artist].filter(Boolean).join(' ');
  const providers = catalogs.filter(id => getMusicProviderById(id));
  const matches = await Promise.allSettled(providers.map(providerId => withRequestTimeout(signal, 8000, async deadline => {
    const search = async term => {
      const page = await browseMusic({ providerId, mode: 'songs', query: term }, deadline);
      return (page.tracks ?? []).find(track => isSameRecording(identity, track));
    };
    const match = await search(query);
    return match ?? (lookupDetails && query !== identity.title && !deadline.aborted ? search(identity.title) : null);
  })));
  if (signal?.aborted) return null;
  for (const match of matches) {
    if (match.status === 'fulfilled' && match.value) return withMusicBrainzArtwork(identity, match.value);
  }
  if (matches.length && matches.every(match => match.status === 'rejected')) throw matches[0].reason;
  return null;
}

/** Resolve sources for a tracklist a few at a time, reporting progress. */
export async function findPlayableSources(recordings, options, signal, onProgress) {
  const results = new Array(recordings.length).fill(null);
  let done = 0;
  let next = 0;
  async function worker() {
    while (next < recordings.length && !signal?.aborted) {
      const index = next++;
      results[index] = await findPlayableSource(recordings[index], options, signal).catch(() => null);
      done++;
      onProgress?.(done, recordings.length);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return results;
}
