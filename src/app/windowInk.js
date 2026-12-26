import { useEffect, useSyncExternalStore } from 'react';

/**
 * The colour of the buttons of the window (minimise, close) while something of its own covers all of it: they are Windows', over
 * whatever the app draws there, and have to be seen on it. Null while it is the app itself that shows (useDesktop.js).
 */
let ink = /** @type {string | null} */ (null);
const listeners = new Set();
const listen = listener => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const tell = next => {
  ink = next;
  for (const listener of listeners) listener();
};

export const useCoverInk = () => useSyncExternalStore(listen, () => ink, () => null);

/** For what covers the window: the colour that is read over it, while it is there. @param {string} colour */
export function useWindowInk(colour) {
  useEffect(() => {
    tell(colour);
    return () => tell(null);
  }, [colour]);
}
