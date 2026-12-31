import { lifeline, onLifeline } from './lifeline.js';

/**
 * Whether YouTube is worth asking. When it fails while others answer (so the connection is not to blame) and it takes its time to
 * do so, it is left alone for some minutes and the reserve goes first: nobody waits ten seconds for each search or each song. A
 * quick failure costs nothing, so it is tried again every time.
 */
const minutes = [3, 8, 15];
const slowly = 3500;

/** @param {{ now?: () => number }} [options] */
export function createHealth({ now = Date.now } = {}) {
  let failing = false;
  let asked = false;
  let until = 0;
  let strikes = 0;
  /** @type {Set<() => void>} */
  const listeners = new Set();
  /** @param {boolean} next */
  function tell(next) {
    if (asked && next === failing) return;
    asked = true;
    failing = next;
    listeners.forEach(listener => listener());
  }
  const health = {
    /** It answered. */
    answered() {
      until = 0;
      strikes = 0;
      tell(false);
    },
    /** It failed, and something else answered meanwhile. @param {number} waited how long it was waited for, in ms */
    failed(waited) {
      if (waited >= slowly && until <= now()) {
        until = now() + minutes[Math.min(strikes, minutes.length - 1)] * 60_000;
        strikes++;
      }
      tell(true);
    },
    /** To be asked again now, whatever happened. */
    again() {
      until = 0;
      strikes = 0;
    },
    /** Whether it is better not to ask it now. */
    get resting() { return until > now() || lifeline().off; },
    /** Whether the last that is known of it is that it fails. */
    get failing() { return failing || lifeline().off; },
    /** Whether something is known of it since the app opened. */
    get asked() { return asked; },
    /** @param {() => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      const stop = onLifeline(listener);
      return () => { listeners.delete(listener); stop(); };
    },
  };
  // What the file of the app says may be just what was missing.
  onLifeline(health.again);
  return health;
}

/** @typedef {ReturnType<typeof createHealth>} Health */

/** Its searches and its pages. */
export const catalogHealth = createHealth();
/** The audio of its songs. */
export const audioHealth = createHealth();
/** Its ordinary page of results, which is only read when the first one fails. */
export const pageHealth = createHealth();

/** Everything is asked again. */
export function forgiveYouTube() {
  for (const health of [catalogHealth, audioHealth, pageHealth]) health.again();
}
