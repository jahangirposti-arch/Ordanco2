import { hasAlternateVersionLabel } from '../recordingVersions.js';
import { isMusicBrainzConfigured, musicBrainzConfigured, musicBrainzRequest } from '../../services/musicBrainzService.js';

export { musicBrainzConfigured };

function comparisonKey(value) {
  return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

function artistKeys(names) {
  return [...new Set(names.map(comparisonKey).filter(Boolean))].sort();
}

function normalizeIsrc(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().replace(/-/g, '').toUpperCase();
  return /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(code) ? code : null;
}

export function matchingRecording(result, { isrc, title, artists, durationMs }) {
  if (!Array.isArray(result?.recordings) || result.count !== result.recordings.length) return null;
  const compatible = new Map();
  for (const recording of result.recordings) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(recording?.id ?? '')) continue;
    if (comparisonKey(recording.title) !== title || comparisonKey(recording.disambiguation) || recording.video) continue;
    const codes = [...new Set((Array.isArray(recording.isrcs) ? recording.isrcs : []).map(normalizeIsrc).filter(Boolean))];
    if (isrc && !codes.includes(isrc)) continue;
    if (!Number.isFinite(recording.length) || Math.abs(recording.length - durationMs) > 2000) continue;
    const credit = recording['artist-credit'];
    if (!Array.isArray(credit)) continue;
    const creditedArtists = artistKeys(credit.map(entry => entry?.name ?? entry?.artist?.name));
    if (creditedArtists.length !== artists.length || creditedArtists.some((artist, index) => artist !== artists[index])) continue;
    const date = recording['first-release-date'];
    compatible.set(recording.id, {
      musicBrainzId: recording.id,
      firstReleaseYear: typeof date === 'string' && /^[1-9]\d{3}(?:-|$)/.test(date) ? Number(date.slice(0, 4)) : undefined,
      isrc: isrc ?? (codes.length === 1 ? codes[0] : undefined),
    });
  }
  return compatible.size === 1 ? compatible.values().next().value : null;
}

function musicBrainzIdentity(track) {
  const title = comparisonKey(track?.title);
  const primaryArtist = comparisonKey(track?.artist);
  if (!title || title.length > 160 || !primaryArtist || primaryArtist.length > 160 || track.metadataPending
    || hasAlternateVersionLabel(track.title) || !Number.isFinite(track.duration) || track.duration <= 0) return null;
  const isrc = normalizeIsrc(track.isrc);
  const artists = artistKeys([track.artist, ...(Array.isArray(track.contributors) ? track.contributors : [])]);
  return { isrc, title, primaryArtist, artists, durationMs: Math.round(track.duration * 1000) };
}

export function musicBrainzLookupKey(track) {
  const identity = musicBrainzIdentity(track);
  return musicBrainzConfigured && identity ? JSON.stringify(identity) : null;
}

const quoted = value => '"' + value.replace(/["\\]/g, character => '\\' + character) + '"';

/** Identify a catalog recording in MusicBrainz for its credits. Only a single, exact match is accepted. */
export async function lookupMusicBrainz(track, signal) {
  const identity = musicBrainzIdentity(track);
  if (!isMusicBrainzConfigured() || !identity || signal?.aborted) return null;
  const { isrc, title, primaryArtist } = identity;
  const query = isrc ? `isrc:${isrc}` : `recording:${quoted(title)} AND artist:${quoted(primaryArtist)}`;
  const result = await musicBrainzRequest('recording', { query, limit: '100' }, { signal });
  if (signal?.aborted) return null;
  if (!Array.isArray(result?.recordings)) throw new Error('MusicBrainz no ha devuelto datos válidos.');
  return matchingRecording(result, identity);
}
