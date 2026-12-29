/**
 * Timers that go on with the screen off. On Android, React Native stops every timer of JavaScript while the app is not on the
 * screen, though its music goes on: a crossfade stayed silent, the sleep timer never came and a request had no end. The
 * native players do go on reporting twice a second while they sound, and `beat()` runs, with each report, what is due.
 *
 * In the foreground, and on iOS and Windows, these are the timers of always: `beat()` finds nothing late.
 *
 * @typedef {() => void} Stop
 */

/** @type {Set<{ at: number, due: () => void }>} */
const pending = new Set();

/** @param {number} ms @param {() => void} run @param {boolean} again @returns {Stop} */
function start(ms, run, again) {
  const entry = { at: Date.now() + ms, due };
  const handle = again ? setInterval(due, ms) : setTimeout(due, ms);
  function stop() {
    pending.delete(entry);
    if (again) clearInterval(handle);
    else clearTimeout(handle);
  }
  function due() {
    if (!pending.has(entry)) return;
    if (again) entry.at = Date.now() + ms;
    else stop();
    run();
  }
  pending.add(entry);
  return stop;
}

/** Runs `run` once, after `ms`. The function it gives back calls it off. @param {number} ms @param {() => void} run */
export const after = (ms, run) => start(ms, run, false);

/** Runs `run` each `ms`, until the function it gives back is called. @param {number} ms @param {() => void} run */
export const every = (ms, run) => start(ms, run, true);

/** Something of the app is awake: what should have run by now, runs. */
export function beat() {
  if (!pending.size) return;
  const now = Date.now();
  for (const entry of [...pending]) if (entry.at <= now) entry.due();
}
