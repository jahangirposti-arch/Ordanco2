import { hasAlternateVersionLabel } from '../catalog/recordingVersions.js';

/**
 * Letters and digits only, without accents or case, so "Café (Live)" and "cafe live" compare equal.
 * @param {unknown} value
 */
export function matchKey(value) {
  return typeof value === 'string'
    ? value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    : '';
}

/** The code of a recording (ISRC) as it is written, or null. @param {unknown} value */
export function isrcCode(value) {
  const code = typeof value === 'string' ? value.replace(/[-\s]/g, '').toUpperCase() : '';
  return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code) ? code : null;
}

/**
 * Whether a playable catalog track is the same recording as a MusicBrainz recording.
 * An ISRC on both sides decides alone. Otherwise title and artist must match exactly and both
 * durations must be known and within three seconds, so a cover, remix or re-upload never stands in.
 * @param {{ title?: string, [key: string]: any } | null | undefined} recording
 * @param {{ title?: string, [key: string]: any } | null | undefined} candidate
 */
export function isSameRecording(recording, candidate) {
  if (!recording?.title || !candidate?.title || candidate.isPlayable === false || candidate.metadataPending || candidate.live) return false;
  const codes = new Set([recording.isrc, ...(recording.isrcs ?? [])].map(isrcCode).filter(Boolean));
  const candidateCode = isrcCode(candidate.isrc);
  if (codes.size && candidateCode) return codes.has(candidateCode);
  if (hasAlternateVersionLabel(candidate.title) && !hasAlternateVersionLabel(recording.title)) return false;
  if (matchKey(candidate.title) !== matchKey(recording.title)) return false;
  const artists = [recording.primaryArtist, recording.artist].map(matchKey).filter(Boolean);
  if (!artists.includes(matchKey(candidate.artist))) return false;
  if (!(recording.duration > 0) || !(candidate.duration > 0)) return false;
  return Math.abs(recording.duration - candidate.duration) <= 3;
}
