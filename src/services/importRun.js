/**
 * The search for the songs of an imported list, one after another and unhurried, so that a list of thousands neither
 * gets the app blocked nor is lost when it is: a song nobody could look for is tried again, never taken for missing.
 */
// Up to this many songs the request gate's own pace is enough; a longer list spreads out, to stay under YouTube's hourly limit.
export const shortList = 300;
const longPace = 3000;
const waits = { limited: 130_000, offline: 20_000 };
const patience = 5;
const batchSize = 3;

export function sleep(ms, signal) {
  return new Promise(resolve => {
    if (signal?.aborted) { resolve(); return; }
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
  });
}

/** How long is left of an import, in minutes. */
export function minutesLeft(total, next) {
  return Math.ceil((total - next) * (total > shortList ? longPace + 400 : 450) / 60_000);
}

// An answer about the song itself: asking again would not change it.
const settled = error => Number.isFinite(error?.status) && error.status >= 400 && error.status < 500 && error.status !== 429;

/**
 * Look for `songs` from `next` on. `find(song)` gives its track or null. `onBatch({ next, tracks, missing })` is called
 * after every few songs, and `onWait(reason)` when the search has to stop for a while ('limited' or 'offline').
 * Resolves with 'done', 'stopped' (the signal) or 'stuck' (no connection after several tries).
 */
export async function runImport({ songs, next = 0, find, onBatch, onWait, signal, wait = sleep }) {
  const pace = songs.length > shortList ? longPace : 0;
  let index = next;
  let failures = 0;
  // Of the batch under way, what has been answered already.
  let answers = new Map();
  while (index < songs.length) {
    if (signal?.aborted) return 'stopped';
    const batch = songs.slice(index, index + batchSize);
    const results = await Promise.allSettled(batch.map((song, position) => (answers.has(position) ? answers.get(position) : find(song))));
    if (signal?.aborted) return 'stopped';
    let reason = null;
    results.forEach((result, position) => {
      if (result.status === 'fulfilled') answers.set(position, result.value);
      else if (settled(result.reason)) answers.set(position, null);
      else if (result.reason?.status === 429) reason = 'limited';
      else reason ??= 'offline';
    });
    if (reason) {
      if (reason === 'offline' && ++failures >= patience) return 'stuck';
      onWait?.(reason);
      await wait(waits[reason], signal);
      continue;
    }
    failures = 0;
    index += batch.length;
    onBatch({
      next: index, tracks: [...answers.values()].filter(Boolean),
      missing: batch.filter((song, position) => !answers.get(position)),
    });
    answers = new Map();
    if (pace && index < songs.length) await wait(pace * batch.length, signal);
  }
  return 'done';
}
