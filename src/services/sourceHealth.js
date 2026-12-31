/**
 * How each source of the app did the last time it was asked. Nothing here is supposed: the page that says that a source works says it
 * because it has just answered (screens/SourcesPage.js). YouTube has its own (youtubeHealth.js), which also decides whether it is asked.
 *
 * @typedef {'audius' | 'radio' | 'musicbrainz' | 'coverart' | 'deezer' | 'lrclib'} SourceId
 * @typedef {{ state: 'works' | 'busy' | 'down', at: number }} SourceState `busy` when it asks to be left alone for a while
 */

/** @type {Map<SourceId, SourceState>} */
const last = new Map();
/** @type {Set<() => void>} */
const listeners = new Set();

/** @param {SourceId} id @param {SourceState['state']} state */
function note(id, state) {
  last.set(id, { state, at: Date.now() });
  listeners.forEach(listener => listener());
}

/** That it does not have what it was asked for is an answer too; that it does not want to give it to the app is not. @param {any} error */
const answered = error => error?.status >= 400 && error.status < 500 && ![401, 403, 429].includes(error.status);
/** @param {any} error */
const busy = error => error?.busy === true || error?.status === 429 || error?.status === 503;

/**
 * Asks a source and writes down how it went. What is cancelled by whoever asked says nothing of the source: `left` is whether they have,
 * which is not the same as the time limit having passed.
 * @template T @param {SourceId} id @param {() => Promise<T>} ask @param {() => boolean | undefined} [left] @returns {Promise<T>}
 */
export async function askSource(id, ask, left = () => false) {
  try {
    const value = await ask();
    note(id, 'works');
    return value;
  } catch (error) {
    if (!left()) note(id, answered(error) ? 'works' : busy(error) ? 'busy' : 'down');
    throw error;
  }
}

/** What is known of a source since the app opened, or undefined when it has not been needed yet. @param {SourceId} id */
export const sourceState = id => last.get(id);

/** @param {() => void} listener */
export function onSourceHealth(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test helper. */
export function forgetSourceHealth() {
  last.clear();
}
