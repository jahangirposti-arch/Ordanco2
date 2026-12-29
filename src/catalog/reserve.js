import { after } from '../services/steadyTimer.js';

/**
 * Asks for something and, when that fails or keeps one waiting, asks the reserve too: the first that has something gives it. With
 * nothing from either, the error is the one of what was asked first.
 *
 * @typedef {import('../services/youtubeHealth.js').Health} Health
 */

/**
 * @template T
 * @param {() => Promise<T>} ask
 * @param {(error?: any) => Promise<T | null>} reserve gives null when it has nothing either; `error` is why it is asked, if it is already known
 * @param {{ health?: Health, signal?: AbortSignal, patience?: number, counts?: (error: any) => boolean }} [options]
 *   `patience` is how long the first is waited for alone, and `counts` whether an error is a failure of the service, and not of what was asked for
 * @returns {Promise<T>}
 */
export async function withReserve(ask, reserve, { health, signal, patience = Infinity, counts = () => true } = {}) {
  const started = Date.now();
  /** @type {any} */
  let failure = null;
  const first = Promise.resolve().then(ask).then(value => {
    health?.answered();
    return { value };
  }, error => {
    failure = error ?? new Error('Sin respuesta');
    return null;
  });
  let stopWaiting = () => {};
  const late = Number.isFinite(patience) ? new Promise(resolve => { stopWaiting = after(patience, () => resolve(null)); }) : first;
  const answer = await Promise.race([first, late]);
  stopWaiting();
  if (answer) return answer.value;
  if (signal?.aborted) throw failure ?? Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });

  const second = Promise.resolve().then(() => reserve(failure ?? undefined)).then(value => (value ? { value, spare: true } : null), () => null);
  const found = await Promise.race([first.then(value => value ?? second), second.then(value => value ?? first)]);
  if (!found) throw failure;
  // What came is of the reserve: the first one is failing, or takes longer than one can wait.
  if ('spare' in found && !signal?.aborted && (!failure || counts(failure))) health?.failed(Date.now() - started);
  return found.value;
}
