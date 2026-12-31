import { deezerExcerpt } from '../catalog/providers/deezer.js';
import { getMusicProvider } from '../catalog/musicProvider.js';
import { withReserve } from '../catalog/reserve.js';
import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { findPlayableSource } from './audioSourceService.js';
import { lifeline } from './lifeline.js';
import { findInSource } from './openSources.js';
import { keepsToVisiblePlayer } from './youtubeAudio.js';
import { audioHealth } from './youtubeHealth.js';

/**
 * Where a song sounds when YouTube does not give its audio: whole, from the listener's own files, from Audius or from one of the
 * places the file of the app names; and otherwise the half minute Deezer gives. It is always the same recording. Of a whole song
 * nothing is said, as the catalogue is one for the listener; `reserve.excerpt` is that there is only a piece of it.
 */
const patience = 5000;

/** From the files of the listener, or from Audius. */
async function elsewhere(track, signal, localTracks) {
  const match = await findPlayableSource(track, { localTracks }, signal);
  const provider = match && getMusicProvider(match);
  if (!provider) return null;
  const source = await provider.resolvePlayback(match, signal);
  if (!source) return null;
  return typeof source === 'object' ? source : { assetId: source };
}

/** The first that has something, or null when none has. */
function firstOf(promises) {
  return new Promise(resolve => {
    let left = promises.length;
    if (!left) resolve(null);
    for (const promise of promises) {
      promise.catch(() => null).then(value => {
        left--;
        if (value || !left) resolve(value ?? null);
      });
    }
  });
}

/** The whole song, or null. */
function wholeSong(track, signal, localTracks) {
  return withRequestTimeout(signal, patience, deadline => firstOf([
    elsewhere(track, deadline, localTracks),
    ...(keepsToVisiblePlayer() ? [] : lifeline().sources).map(source => findInSource(source, track, { signal: deadline })),
  ])).catch(() => null);
}

/** The half minute of it that can be heard, or null. */
function excerptOf(track, signal) {
  return withRequestTimeout(signal, patience, deadline => deezerExcerpt(track, { signal: deadline }))
    .then(found => found && { ...found, reserve: { excerpt: true } }).catch(() => null);
}

// What went wrong was the song, and not YouTube; or nothing did, and it was not asked.
const ofTheSong = error => error?.videoGone === true || error?.chosen === true || /^No encontramos|^Las versiones de esta/.test(error?.message ?? '');
// It answers, but keeps the audio: the whole song in the visible player is better than a piece of it.
const leavesTheVideo = error => error?.name === 'YouTubeAudioUnavailable' && error.reached === true;

/**
 * The audio `ask` gets from YouTube, or the one of the reserve when it does not come or takes too long. Half a minute is only taken
 * once it is known that YouTube will not give the song, neither to hear nor to watch.
 */
export function orReserve(track, signal, ask, { localTracks = [], wait = 6000 } = {}) {
  if (!track?.title || !track.artist || track.live) return ask();
  const asked = Promise.resolve().then(ask);
  const outcome = asked.then(() => null, error => error);
  return withReserve(() => asked, async () => {
    const excerpt = excerptOf(track, signal);
    const whole = await wholeSong(track, signal, localTracks);
    if (whole) return whole;
    const error = await outcome;
    return error && !leavesTheVideo(error) ? excerpt : null;
  }, { health: audioHealth, signal, patience: wait, counts: error => !ofTheSong(error) });
}
