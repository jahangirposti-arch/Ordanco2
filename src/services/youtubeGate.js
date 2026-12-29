import { after } from './steadyTimer.js';

/**
 * Every request to YouTube's internal API (YouTube Music's catalog and the audio player) passes through here, so
 * the app never sends a burst: at most two at a time, and when more are waiting, each starts after a short random
 * pause, as a person browsing would. A lone request, the usual case while listening, starts at once. Audio
 * requests (`urgent`) go to the front of the queue and start as soon as there is a place, so a song never waits behind Home
 * or a playlist import, nor for a pause that does not end with the screen off (steadyTimer.js).
 */
const limit = 2;
const pauseMs = [120, 380];
let active = 0;
let scheduled = false;
/** @type {Array<{ run: () => void, urgent: boolean }>} */
const queue = [];

function abortError() {
  return Object.assign(new Error('Se canceló la consulta.'), { name: 'AbortError' });
}

function next() {
  while (queue[0]?.urgent && active < limit) queue.shift()?.run();
  if (scheduled || !queue.length || active >= limit) return;
  scheduled = true;
  after(pauseMs[0] + Math.random() * (pauseMs[1] - pauseMs[0]), () => {
    scheduled = false;
    if (active < limit) queue.shift()?.run();
    next();
  });
}

/**
 * Run `task` (a function returning a promise) when the gate lets it through.
 * @template T
 * @param {() => T | Promise<T>} task
 * @param {{ signal?: AbortSignal | null, urgent?: boolean }} [options]
 * @returns {Promise<T>}
 */
export function throughGate(task, { signal, urgent = false } = {}) {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const run = () => {
      signal?.removeEventListener?.('abort', cancel);
      active++;
      // The slot is freed before the caller hears back, so its next request can take it.
      Promise.resolve().then(task).finally(() => {
        active--;
        next();
      }).then(resolve, reject);
    };
    function cancel() {
      const index = queue.indexOf(waiting);
      if (index === -1) return;
      queue.splice(index, 1);
      reject(abortError());
    }
    if (active < limit && (urgent || !queue.length)) {
      run();
      return;
    }
    const waiting = { run, urgent };
    if (urgent) queue.unshift(waiting);
    else queue.push(waiting);
    signal?.addEventListener?.('abort', cancel, { once: true });
    next();
  });
}
