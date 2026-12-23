import { useEffect, useSyncExternalStore } from 'react';
import { useSharedValue } from 'react-native-reanimated';

const noClock = { subscribe: () => () => {}, get: () => null };

/**
 * Where the song is, by the last `report` of the native player. Before the audio is ready, and while the visible YouTube
 * player plays, the position is the one `usePlayback` gives.
 */
function position({ isLoaded, duration, currentTime: known, videoMode, progress: estimate }, report) {
  const live = isLoaded && !videoMode && Number.isFinite(report?.currentTime) && report.currentTime > 0;
  const currentTime = live ? report.currentTime : known;
  return { currentTime, progress: duration > 0 ? Math.min(100, currentTime / duration * 100) : estimate };
}

/**
 * The position of the current song, updated with every report of the native player (every 500 ms), and its
 * progress in percent. Only the view that calls it re-renders: the app itself follows the player at a slower pace
 * (see `statusWorthRendering` in usePlayback).
 */
export function usePlaybackTime(audio) {
  const clock = audio.clock ?? noClock;
  const report = useSyncExternalStore(clock.subscribe, clock.get);
  return position({ ...audio.status, videoMode: audio.videoMode, progress: audio.progress }, report);
}

/**
 * The same progress from 0 to 1, as a shared value: nothing renders again as it moves. For the line of the mini player,
 * which is always there, also while the system animates the bar that holds it.
 */
export function usePlaybackProgress(audio) {
  const fraction = useSharedValue(0);
  const { clock = noClock, videoMode, progress } = audio;
  const { isLoaded, duration, currentTime } = audio.status;
  useEffect(() => {
    const tell = () => {
      const now = position({ isLoaded, duration, currentTime, videoMode, progress }, clock.get());
      fraction.set(Math.max(0, now.progress || 0) / 100);
    };
    tell();
    return clock.subscribe(tell);
  }, [clock, currentTime, duration, fraction, isLoaded, progress, videoMode]);
  return fraction;
}
