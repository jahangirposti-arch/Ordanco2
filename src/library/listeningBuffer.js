/**
 * Listening progress reaches the library every few seconds while a song plays. Each report changed the whole
 * library, so the mixes, the profile and the device database followed it every 8 seconds. Progress now waits
 * here and reaches the library together, at most `interval` ms later. Anything else (a start, a skip, a finished
 * song) carries the waiting progress with it at once, and so does progress reported while the app is not in
 * front, which may be the last chance before the system stops it.
 *
 * `setCommit` names the function that adds the events to the library; until there is one, they keep waiting.
 *
 * @typedef {{ type: string, [key: string]: any }} ListeningEvent
 * @param {{ commit?: ((events: ListeningEvent[]) => void) | null, interval?: number, isActive?: () => boolean,
 *   schedule?: (callback: () => void, ms: number) => any, cancel?: (timer: any) => void }} [options]
 */
export function createListeningBuffer({ commit = null, interval = 30_000, isActive = () => true,
  schedule = setTimeout, cancel = clearTimeout } = {}) {
  /** @type {ListeningEvent[]} */
  let pending = [];
  /** @type {any} */
  let timer = null;
  let save = commit;
  function flush() {
    cancel(timer);
    timer = null;
    if (!pending.length || !save) return;
    const events = pending;
    pending = [];
    save(events);
  }
  return {
    /** @param {ListeningEvent} event */
    add(event) {
      pending.push(event);
      if (event?.type !== 'progress' || !isActive()) flush();
      else timer ??= schedule(flush, interval);
    },
    flush,
    /** Let go of what is waiting, when the history it was for has been erased. */
    forget() {
      cancel(timer);
      timer = null;
      pending = [];
    },
    /** @param {(events: ListeningEvent[]) => void} next */
    setCommit(next) {
      save = next;
    },
  };
}
