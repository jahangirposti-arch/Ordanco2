/**
 * Something that is read before anybody asks for it, once. The first `take` gets that read; every other one reads again.
 *
 * Android can close the window of the app and open another one later in the same JavaScript, as when it is taken out of the recent
 * apps while music plays. What was read when the app started is old by then: shown again it would also be saved, over all that
 * was done since.
 * @template T
 * @param {() => Promise<T>} read
 */
export function readAhead(read) {
  /** @type {Promise<T> | null} */
  let first = read();
  return {
    /** When the first read has ended, well or badly. */
    ready: first.then(() => {}, () => {}),
    /** @returns {Promise<T>} */
    take() {
      const taken = first ?? read();
      first = null;
      return taken;
    },
  };
}
