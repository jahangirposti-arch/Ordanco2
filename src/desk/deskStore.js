import { useSyncExternalStore } from 'react';
import { isPlaylistSort } from '../library/playlistView.js';

/**
 * How the window of a computer is arranged: what belongs to this computer and not to the library, so it does not go to the phone
 * with the playlists. It is kept by the page itself, and read before anything is drawn.
 */
const initial = Object.freeze({
  // The library along the start of the window: how wide it is, and whether only its covers are left.
  side: 0, folded: false,
  // What one click on a song does, and what the wheel of the mouse does when it is pressed on it.
  click: 'play', middle: 'queue',
  // The column the songs of the library are in order by, or nothing for the order of the library.
  songSort: '',
  // The device the music comes out of: its id and its name, or nothing for the one Windows uses.
  output: '', outputName: '',
});

const choices = { click: ['play', 'choose'], middle: ['queue', 'next', 'favorite', 'playlist', 'none'] };
export const sideLimits = Object.freeze({ narrowest: 208, widest: 380, folds: 150, folded: 64 });

/** Only what can be: a file that was touched, or one of another version, does not leave the window in pieces. */
export function readDesk(value) {
  const kept = { ...initial };
  if (!value || typeof value !== 'object') return kept;
  for (const [name, usual] of Object.entries(initial)) {
    const asked = value[name];
    if (typeof asked !== typeof usual || (choices[name] && !choices[name].includes(asked)) || (name === 'songSort' && asked && !isPlaylistSort(asked))) continue;
    kept[name] = name === 'side' ? (asked > 0 ? Math.min(sideLimits.widest, Math.max(sideLimits.narrowest, Math.round(asked))) : 0) : asked;
  }
  return kept;
}

export function createDeskStore(storage, key = 'ondarco-desk') {
  const listeners = new Set();
  let state = readDesk(null);
  try {
    state = readDesk(JSON.parse(storage?.getItem(key) ?? 'null'));
  } catch {
    // It starts again as it comes.
  }
  return {
    get: () => state,
    set(changes) {
      const next = readDesk({ ...state, ...changes });
      if (Object.keys(next).every(name => next[name] === state[name])) return;
      state = next;
      try {
        storage?.setItem(key, JSON.stringify(state));
      } catch {
        // It lasts for as long as the window does.
      }
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export const deskStore = createDeskStore(typeof document === 'undefined' ? null : globalThis.localStorage);

/** How the window is arranged now, for what is drawn by it. */
export const useDesk = () => useSyncExternalStore(deskStore.subscribe, deskStore.get);
