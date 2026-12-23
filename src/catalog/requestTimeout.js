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
  const timeout = setTimeout(abort, milliseconds);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
