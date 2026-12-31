import { Platform } from 'react-native';
import appConfig from '../../app.json';
import { getVideoMatch, rememberMusicEntities, removeVideoMatch, saveVideoMatch } from '../library/deviceLibrary.js';
import { deezerProvider } from '../catalog/providers/deezer.js';
import { getRecording } from './musicBrainzService.js';
import { heardVideoId } from './songVersions.js';
import { getYouTubeAudio, keepsToVisiblePlayer } from './youtubeAudio.js';
import { isVideoId, isYouTubeRecording, youtubeVideoId } from './youtubeData.js';
import { findOnYouTubeMusic } from './youtubeMusic.js';

// A kept link the native player could not open is forgotten, so the next attempt asks YouTube again.
export { forgetAudioLink } from './youtubeAudio.js';

const android = Platform.OS === 'android';
const appId = android ? appConfig.expo.android.package : appConfig.expo.ios.bundleIdentifier;
export const embedOrigin = 'https://' + appId.toLowerCase();

// Until this day a music video could be kept as the match of a recording that has its song too: those are looked for again.
const songsFirstSince = Date.UTC(2026, 11, 31);
const recordingMbid = track => track.mbid ?? track.id.slice('musicbrainz:recording:'.length);
// Uploads YouTube refused to play in this app (embedding blocked, removed…), and the other matches of
// each search, so a refusal moves to the next match without spending another search.
const unplayable = new Set();
const alternatives = new Map();

/** Forget a video the embedded player refused, so the next attempt uses the following match. */
export async function rejectYouTubeVideo(track, videoId) {
  if (isVideoId(videoId)) unplayable.add(videoId);
  if (isYouTubeRecording(track)) await removeVideoMatch(recordingMbid(track)).catch(() => {});
}

/** The uploads of a recording on YouTube Music, best first: its songs, then its music videos. No key, no quota. */
async function matchRecording(recording, signal) {
  const found = await findOnYouTubeMusic(recording, { signal });
  return signal?.aborted ? [] : found;
}

/** The upload of a song of Deezer, which is looked for once in each session. */
async function matchDeezerSong(track, signal) {
  if (!alternatives.has(track.id)) {
    const found = await matchRecording(track.title && track.artist ? track : await deezerProvider.getTrack(track.id, signal), signal);
    if (signal?.aborted) return null;
    alternatives.set(track.id, found);
  }
  return alternatives.get(track.id).find(id => !unplayable.has(id)) ?? null;
}

export async function resolveYouTubeRecording(track, signal) {
  // A YouTube Music song is its own video, or the one of its record: there is nothing to match.
  const direct = youtubeVideoId(track);
  if (direct) return [heardVideoId(track), direct].find(id => !unplayable.has(id)) ?? null;
  if (!isYouTubeRecording(track)) return matchDeezerSong(track, signal);
  const mbid = recordingMbid(track);
  const previous = await getVideoMatch(mbid);
  if (signal?.aborted) return null;
  // The repository expires associations before returning them.
  if (isVideoId(previous?.videoId) && !unplayable.has(previous.videoId) && previous.verifiedAt >= songsFirstSince) return previous.videoId;
  if (previous) await removeVideoMatch(mbid);
  const recording = track.duration > 0 && track.artist ? track : { ...track, ...await getRecording(mbid, signal) };
  if (signal?.aborted) return null;
  // A search already made this session is not repeated: YouTube would return the same uploads.
  if (!alternatives.has(mbid)) {
    const found = await matchRecording(recording, signal);
    if (signal?.aborted) return null;
    alternatives.set(mbid, found);
  }
  const videoId = alternatives.get(mbid).find(id => !unplayable.has(id));
  if (!videoId) return null;
  // Remembering the match only speeds up the next time: playback does not wait for the database.
  Promise.all([rememberMusicEntities([recording]), saveVideoMatch(mbid, videoId, Date.now())]).catch(() => {});
  return videoId;
}

function unavailable(message) {
  return Object.assign(new Error(message), { name: 'PlaybackUnavailableError' });
}

// Sources prepared for the next song in the queue. Stream links expire, so they are used once and soon.
const prepared = new Map();
const preparedLifetime = 10 * 60_000;

/**
 * The audio of the recording's YouTube match, for Expo Audio. When the upload is gone the next match
 * is tried; when YouTube withholds the audio, a `YouTubeAudioUnavailable` error lets the caller fall
 * back to the visible player. `light` is for the audio that spends less data.
 */
export async function resolveYouTubeAudio(track, signal, { light = false } = {}) {
  const ready = prepared.get(track.id);
  prepared.delete(track.id);
  if (ready && ready.light === light && ready.at > Date.now() - preparedLifetime && !keepsToVisiblePlayer()) {
    const source = await ready.source.catch(() => null);
    if (source && !signal?.aborted) return source;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    let videoId;
    try {
      videoId = await resolveYouTubeRecording(track, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      throw unavailable(/^(?:El catálogo|Faltan? |No se pudo consultar)/.test(error?.message)
        ? error.message : 'No se pudo consultar el catálogo. Comprueba tu conexión e inténtalo de nuevo.');
    }
    if (signal?.aborted) throw Object.assign(new Error('Se canceló la reproducción.'), { name: 'AbortError' });
    if (!videoId) throw unavailable('No encontramos esta canción con el mismo título, artista y duración.');
    try {
      return await getYouTubeAudio(videoId, { platform: Platform.OS, light, signal });
    } catch (error) {
      if (error?.name !== 'YouTubeAudioUnavailable' || !error.videoGone) throw error;
      await rejectYouTubeVideo(track, videoId);
    }
  }
  throw unavailable('Las versiones de esta canción no están disponibles.');
}

/**
 * Resolve the next song while the current one ends, so it starts without a pause. It is not cancelled
 * when the song changes: that is exactly when the result is needed.
 */
export function prepareYouTubeAudio(track, { light = false } = {}) {
  const previous = prepared.get(track.id);
  if (previous && previous.light === light && previous.at > Date.now() - preparedLifetime) return previous.source;
  const source = resolveYouTubeAudio(track, undefined, { light });
  prepared.set(track.id, { at: Date.now(), light, source });
  source.catch(() => { if (prepared.get(track.id)?.source === source) prepared.delete(track.id); });
  return source;
}
