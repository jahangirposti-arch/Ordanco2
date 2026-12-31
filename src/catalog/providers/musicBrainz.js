import { isNobody } from '../../library/songKey.js';
import { isrcCode, matchKey } from '../../services/recordingMatch.js';
import { getRecording, isMbid, isMusicBrainzConfigured, musicBrainzRequest, recordingsByCode } from '../../services/musicBrainzService.js';
import { splitTitle } from '../cleanTitle.js';
import { hasAlternateVersionLabel } from '../recordingVersions.js';

/**
 * The record of a song: its recording in MusicBrainz, the year it first came out and who made it.
 *
 * With the code of the recording (ISRC) it is asked for directly. Without it, it has to be searched for by its title, its artist and its
 * length: a well-known song has hundreds of recordings there, and the length leaves the concerts and the remixes out.
 */
const tolerance = 3000;
const longest = 160;

const firstArtist = track => String(track?.primaryArtist || String(track?.artist ?? '').split(/\s*(?:&|,|\bfeat\.?|\bft\.?)\s*/i)[0]).trim();

/**
 * What tells a song from the rest, or null when there is not enough to look for it.
 * @returns {{ mbid?: string, isrc: string | null, title: string, artist: string, durationMs: number, version: boolean } | null}
 */
export function songIdentity(track) {
  if (!track || track.metadataPending || track.live || track.kind === 'station') return null;
  const mbid = track.providerId === 'musicbrainz' ? track.mbid : track.musicBrainzId;
  const title = splitTitle(track.title).name;
  const artist = firstArtist(track);
  const isrc = isrcCode(track.isrc);
  if (!title || title.length > longest || artist.length > longest || isNobody(artist)) return null;
  if (!isMbid(mbid) && !isrc && !(Number.isFinite(track.duration) && track.duration > 0)) return null;
  return { ...(isMbid(mbid) ? { mbid } : {}), isrc, title, artist, durationMs: track.duration > 0 ? Math.round(track.duration * 1000) : 0, version: hasAlternateVersionLabel(track.title) };
}

const quoted = value => '"' + value.replace(/["\\]/g, character => '\\' + character) + '"';
const yearOf = date => (typeof date === 'string' && /^[1-9]\d{3}(?:-|$)/.test(date) ? Number(date.slice(0, 4)) : null);
const apart = (recording, { durationMs }) => (durationMs && Number.isFinite(recording.length) ? Math.abs(recording.length - durationMs) : null);

/** Whether an artist of the credit is the one of the song: "Karan Aujla & Gurlez Akhtar" is by "Karan Aujla". */
function isBy(recording, { artist }) {
  const wanted = matchKey(artist);
  const credit = Array.isArray(recording['artist-credit']) ? recording['artist-credit'] : [];
  return credit.some(entry => [entry?.name, entry?.artist?.name].some(name => matchKey(name) === wanted)) || matchKey(credit.map(entry => `${entry?.name ?? ''}${entry?.joinphrase ?? ''}`).join('')) === wanted;
}

/**
 * The recording of a song among some, and the first year any that is the same came out. Of several equal ones (an album and its
 * reissues are often apart), the one most records carry. Null when none is it: another song never stands in.
 */
export function pickRecording(recordings, identity, { byCode = false } = {}) {
  const title = matchKey(identity.title);
  const same = (Array.isArray(recordings) ? recordings : []).filter(recording => {
    if (!isMbid(recording?.id) || recording.video || !isBy(recording, identity)) return false;
    // The code already says which recording it is, however its title is written.
    if (byCode) return true;
    const distance = apart(recording, identity);
    return matchKey(splitTitle(recording.title).name) === title && !hasAlternateVersionLabel(recording.title) && !hasAlternateVersionLabel(`(${recording.disambiguation ?? ''})`)
      && distance != null && distance <= tolerance;
  });
  if (!same.length) return null;
  const weight = recording => (recording.isrcs?.length ? 1000 : 0) + (recording.releases?.length ?? 0) - (apart(recording, identity) ?? 0) / 1000;
  const [best] = [...same].sort((a, b) => weight(b) - weight(a));
  const years = same.map(recording => yearOf(recording['first-release-date'])).filter(Boolean);
  const codes = [...new Set((best.isrcs ?? []).map(isrcCode).filter(Boolean))];
  return { mbid: best.id, firstReleaseYear: years.length ? Math.min(...years) : undefined, isrc: identity.isrc ?? (codes.length === 1 ? codes[0] : undefined) };
}

async function search(identity, signal) {
  // By its title and length a remix or a concert cannot be told from the others: those are only known by their code.
  if (identity.version || !identity.durationMs) return null;
  const { title, artist, durationMs } = identity;
  const result = await musicBrainzRequest('recording', {
    query: `recording:${quoted(title)} AND artist:${quoted(artist)} AND dur:[${durationMs - tolerance} TO ${durationMs + tolerance}] AND video:false`, limit: '50',
  }, { signal });
  if (!Array.isArray(result?.recordings)) throw new Error('El catálogo no ha devuelto datos válidos.');
  return pickRecording(result.recordings, identity);
}

/**
 * The record of a song, or null when it is not there. `isrc` is the code of its recording when somebody else knows it.
 * @returns {Promise<{ mbid: string, firstReleaseYear?: number, isrc?: string, credits: import('../../services/recordingCredits.js').Credit[] } | null>}
 */
export async function lookupMusicBrainz(track, signal, { isrc } = {}) {
  const known = songIdentity(track);
  if (!isMusicBrainzConfigured() || !known || signal?.aborted) return null;
  const identity = { ...known, isrc: known.isrc ?? isrcCode(isrc) };
  const found = identity.mbid ? { mbid: identity.mbid }
    : (identity.isrc && pickRecording(await recordingsByCode(identity.isrc, signal), identity, { byCode: true })) || await search(identity, signal);
  if (!found) return null;
  const recording = await getRecording(found.mbid, signal);
  return { mbid: found.mbid, firstReleaseYear: found.firstReleaseYear ?? recording.releaseYear, isrc: found.isrc ?? recording.isrc, credits: recording.credits };
}
