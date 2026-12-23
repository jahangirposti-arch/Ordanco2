import { hasAlternateVersionLabel } from '../catalog/recordingVersions.js';
import { getDeezerRelatedArtists, getDeezerTopTracks, searchDeezerArtists } from '../services/deezerService.js';
import { searchRecordings } from '../services/musicBrainzService.js';
import { youtubeVideoId } from '../services/youtubeData.js';

/**
 * A radio for the queue: the best-known songs of the artist playing now, alternated with those of a few
 * related artists. Deezer chooses the songs; each one is matched to its MusicBrainz recording, so it plays
 * through the same YouTube match, history and favorites as a MusicBrainz search result.
 */

function words(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’‘`´]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The title without notes: "Yellow (2000 remaster)", "Yellow - Live" and "Yellow" read "yellow". */
function titleWords(title) {
  return words(String(title ?? '').replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s[-–—]\s.*$/, ''));
}

/** The song regardless of recording, so two recordings of one song never both reach the queue. */
export function songKey(track) {
  const title = titleWords(track?.title);
  const artist = words(track?.primaryArtist || String(track?.artist ?? '').split(/\s*(?:&|,|\bfeat\.?|\bft\.?|\bx\b)\s*/i)[0]);
  return title && artist ? artist + '|' + title : '';
}

/**
 * Interleave the seed artist's songs with the related artists' songs, the seed artist on every other turn,
 * without versions (live, remix…), songs already heard or queued, or two recordings of one song.
 * Mostly the best-known songs, in a different order each time.
 */
export function composeRadio({ seed = [], similar = [], exclude = [], count = 12, random = Math.random }) {
  const taken = new Set(exclude.map(songKey).filter(Boolean));
  const prepare = (tracks, depth) => {
    const keys = new Set();
    const unique = [];
    for (const track of tracks) {
      const key = songKey(track);
      if (!key || taken.has(key) || keys.has(key) || hasAlternateVersionLabel(track.fullTitle ?? track.title) || hasAlternateVersionLabel(`(${track.version ?? ''})`)) continue;
      keys.add(key);
      unique.push(track);
      if (unique.length >= depth) break;
    }
    return unique.map((track, index) => ({ track, rank: index + random() * 5 })).sort((a, b) => a.rank - b.rank).map(entry => entry.track);
  };
  const seedPool = prepare(seed, 15);
  const pools = similar.map(entry => prepare(entry.tracks ?? [], 8)).filter(pool => pool.length);
  const result = [];
  const take = pool => {
    while (pool.length) {
      const track = pool.shift();
      const key = songKey(track);
      if (taken.has(key)) continue;
      taken.add(key);
      result.push(track);
      return;
    }
  };
  let similarTurn = 0;
  for (let step = 0; result.length < count; step++) {
    const live = pools.filter(pool => pool.length);
    if (!seedPool.length && !live.length) break;
    if (seedPool.length > 0 && (step % 2 === 0 || !live.length)) take(seedPool);
    else take(live[similarTurn++ % live.length]);
  }
  return result;
}

const otherPerformance = /\b(?:live|en vivo|en directo|acoustic|acustic[oa]|unplugged|remix|instrumental|karaoke|demo|cover|a ?capp?ella)\b/;

function creditNames(track) {
  return [track.primaryArtist, ...String(track.artist ?? '').split(/\s*(?:&|,|\+|\/|\bfeat\.?|\bft\.?|\bfeaturing\b|\bx\b|\by\b|\band\b|\bwith\b|\bcon\b)\s*/i)]
    .map(name => words(name).replace(/ /g, '')).filter(Boolean);
}

/**
 * The MusicBrainz recording of a Deezer song: the same title, an artist of the credit, a compatible length
 * and no other performance. Recordings with a length and a cover rank first.
 */
export function pickRecording(song, recordings) {
  const title = titleWords(song.title);
  const credits = new Set(creditNames(song));
  const wantsVersion = otherPerformance.test(words(`${song.fullTitle ?? ''} ${song.version ?? ''}`));
  const candidates = recordings.filter(recording => {
    if (titleWords(recording.title) !== title) return false;
    if (!creditNames(recording).some(name => credits.has(name))) return false;
    const notes = words(`${recording.title} ${recording.disambiguation ?? ''}`);
    if (!wantsVersion && (otherPerformance.test(notes) || hasAlternateVersionLabel(recording.title))) return false;
    return !(song.duration && recording.duration) || Math.abs(song.duration - recording.duration) <= Math.max(8, song.duration * .05);
  });
  const rank = recording => (recording.duration ? 0 : 20) + (recording.releaseGroupId ? 0 : 5)
    + (song.duration && recording.duration ? Math.abs(song.duration - recording.duration) : 0);
  return candidates.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

const quote = (value, limit) => '"' + String(value).replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit) + '"';

/** Search MusicBrainz for the song's recording, and keep the Deezer cover and length where it has none. */
export async function findRecording(song, signal, search = searchRecordings) {
  const { tracks } = await search(`recording:${quote(song.title, 60)} AND artist:${quote(song.primaryArtist, 40)}`, signal);
  const recording = pickRecording(song, tracks);
  if (!recording) return null;
  const covers = song.covers ?? [];
  const merge = list => [...new Set([...covers, ...(list ?? [])].filter(Boolean))];
  return {
    ...recording,
    duration: recording.duration ?? song.duration,
    deezerArtistId: song.deezerArtistId,
    artworkUrl: covers[0] ?? recording.artworkUrl,
    artworkUrls: merge(recording.artworkUrls),
    artworkLargeUrls: merge(recording.artworkLargeUrls),
    thumbnailUrl: covers[0] ?? recording.thumbnailUrl,
    thumbnailUrls: merge(recording.thumbnailUrls),
  };
}

const placeholderArtists = new Set(['tu musica', 'unknown', 'desconocido', 'various artists', 'varios artistas']);

/** The Deezer artist of a track: the one a radio song came from, or the exact name match of a search. */
async function deezerArtistFor(track, signal, search) {
  if (Number.isSafeInteger(track.deezerArtistId)) return track.deezerArtistId;
  const name = track.primaryArtist || String(track.artist ?? '').split(/\s*(?:&|,|\bfeat\.?|\bft\.?)\s*/i)[0];
  const key = words(name).replace(/ /g, '');
  if (!key || placeholderArtists.has(words(name))) return null;
  const artists = await search(name, { signal });
  return artists.find(artist => words(artist.name).replace(/ /g, '') === key)?.id ?? null;
}

export const radioServices = Object.freeze({
  searchArtists: searchDeezerArtists, topTracks: getDeezerTopTracks, relatedArtists: getDeezerRelatedArtists, findRecording,
});

/**
 * YouTube Music's own radio for the song, or for the same song found on YouTube Music when it comes from
 * another catalog. One request, and every song is ready to play.
 */
async function youtubeRadio(track, { exclude, count, signal, onTrack, services }) {
  const videoId = youtubeVideoId(track) ?? (await services.findYouTubeSong?.(track, { signal }))?.externalId;
  if (!videoId) return [];
  const songs = await services.youtubeRadio(videoId, { signal });
  const ids = new Set([track.id, ...exclude.map(entry => entry.id)]);
  const keys = new Set([track, ...exclude].map(songKey).filter(Boolean));
  const found = [];
  for (const song of songs) {
    if (found.length >= count) break;
    const key = songKey(song);
    if (ids.has(song.id) || (key && keys.has(key)) || hasAlternateVersionLabel(song.title)) continue;
    ids.add(song.id);
    if (key) keys.add(key);
    found.push(song);
  }
  if (signal?.aborted) throw abortError();
  found.forEach(song => onTrack?.(song));
  return found;
}

/**
 * Recommended songs to follow `track`. YouTube Music's radio comes first when it is available; otherwise
 * Deezer chooses the songs and each one is handed to `onTrack` as soon as MusicBrainz confirms it, one
 * lookup at a time so the listener's own searches never wait long.
 */
export async function buildRadio(track, {
  exclude = [], count = 10, similarArtists = 3, signal, random = Math.random, onTrack, services = radioServices,
} = {}) {
  if (!track) return [];
  if (services.youtubeRadio) {
    try {
      const found = await youtubeRadio(track, { exclude, count, signal, onTrack, services });
      if (found.length) return found;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  const rethrowAbort = error => { if (signal?.aborted || error?.name === 'AbortError') throw error; return []; };
  const artistId = await deezerArtistFor(track, signal, services.searchArtists);
  if (!artistId) throw new Error('Deezer no conoce a este artista.');
  const [seed, related] = await Promise.all([
    services.topTracks(artistId, { signal, limit: 25 }).catch(rethrowAbort),
    services.relatedArtists(artistId, { signal, limit: 10 }).catch(rethrowAbort),
  ]);
  // A few of the closest artists, not always the same ones.
  const chosen = related.slice(0, 6).map((artist, index) => ({ artist, rank: index + random() * 3 }))
    .sort((a, b) => a.rank - b.rank).slice(0, similarArtists).map(entry => entry.artist);
  const neighbours = await Promise.all(chosen.map(async artist => ({
    artist, tracks: await services.topTracks(artist.id, { signal, limit: 10 }).catch(rethrowAbort),
  })));
  const songs = composeRadio({ seed, similar: neighbours, exclude: [track, ...exclude], count: count * 2, random });
  if (!songs.length) throw new Error('No hay recomendaciones para este artista.');
  const excluded = new Set(exclude.map(entry => entry.id).concat(track.id));
  const found = [];
  let failures = 0;
  const lookup = async song => {
    try {
      return await services.findRecording(song, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      // MusicBrainz asks clients to pause for a few seconds when it is busy; try this song once more after.
      if (![429, 503].includes(error?.status)) throw error;
      await pause(retryDelay, signal);
      return services.findRecording(song, signal);
    }
  };
  for (const song of songs) {
    if (found.length >= count) break;
    if (signal?.aborted) throw abortError();
    const recording = await lookup(song).catch(error => { if (signal?.aborted) throw error; failures++; return null; });
    if (!recording || excluded.has(recording.id)) continue;
    excluded.add(recording.id);
    found.push(recording);
    onTrack?.(recording);
  }
  if (!found.length && failures) throw new Error('MusicBrainz no respondió. Inténtalo en un momento.');
  return found;
}

const retryDelay = 6000;
const abortError = () => Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });

function pause(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, milliseconds);
    const abort = () => { clearTimeout(timer); reject(abortError()); };
    signal?.addEventListener('abort', abort, { once: true });
  });
}
