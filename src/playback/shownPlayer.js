import { useState } from 'react';

const shownStatus = ['playing', 'isBuffering', 'isLoaded', 'duration'];

/** Whether the clock says where the song is. Before the audio is ready, and in YouTube's visible player, the status does. */
export function followsClock(audio) {
  return Boolean(audio.status.isLoaded) && !audio.videoMode;
}

/**
 * Whether two states of the player look the same. Where the song is does not count while the clock tells it
 * (usePlaybackTime): the time runs, and nothing else has changed.
 */
export function samePlayer(shown, next) {
  if (shown === next) return true;
  if (Object.keys(next).some(key => key !== 'status' && key !== 'progress' && !Object.is(shown[key], next[key]))) return false;
  if (shownStatus.some(key => !Object.is(shown.status[key], next.status[key]))) return false;
  return followsClock(next) || Object.is(shown.status.currentTime, next.status.currentTime);
}

/**
 * The player as the app shows it: the same object until something that is drawn changes. usePlayback gives a new one with
 * every report it hears, every two seconds, and all that is given it would be drawn again each time.
 */
export function useShownPlayer(audio) {
  const [shown, setShown] = useState(audio);
  if (samePlayer(shown, audio)) return shown;
  setShown(audio);
  return audio;
}
