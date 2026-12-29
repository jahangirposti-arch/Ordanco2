import { after } from '../services/steadyTimer.js';

/**
 * Run `run` with a signal that aborts after `milliseconds`, or as soon as the caller's `signal` does.
 * @template T
 * @param {AbortSignal | null | undefined} signal
 * @param {number} milliseconds
 * @param {(signal: AbortSignal) => Promise<T>} run
 * @returns {Promise<T>}
 */
export async function withRequestTimeout(signal, milliseconds, run) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const stopWaiting = after(milliseconds, abort);
  try {
    return await run(controller.signal);
  } finally {
    stopWaiting();
    signal?.removeEventListener('abort', abort);
  }
}
