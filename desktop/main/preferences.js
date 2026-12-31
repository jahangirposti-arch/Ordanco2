import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const initial = Object.freeze({
  // The window as it was left.
  bounds: null, maximized: false,
  // The colour of the page, for the window to open in it.
  paper: '#061B1B',
  // Which of the two icons it has, `day` or `night`: that of its theme (logo.js).
  logo: 'night',
  // Closing the window leaves the music and the app by the clock.
  keepRunning: true,
  // Whether the app has already asked Windows to open it with the session, and put its shortcuts: both are done once, so that
  // whoever takes them away does not find them back.
  settled: false,
  // The phones that have the same library, and their keys, which only this user of Windows can read: { port, devices, vault } (sync.js).
  sync: null,
  // The record that floats over the other programs (disc.js): how large, whether over everything, and where it was left; and whether
  // it comes out when the window is minimized.
  disc: { size: 'medium', onTop: true }, discOnMinimize: false,
  // Whether the listener knows where the app goes when its window is minimized or closed.
  toldOfTray: false,
});

/** What the app remembers of this computer. The preferences of the library are in the library. */
export function createPreferences(path) {
  let values = { ...initial };
  try {
    values = { ...initial, ...JSON.parse(readFileSync(path, 'utf8')) };
  } catch {
    // The first time, or a file that was cut short: it starts again.
  }
  return {
    get: name => values[name],
    set(changes) {
      values = { ...values, ...changes };
      try {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path + '.new', JSON.stringify(values, null, 2));
        renameSync(path + '.new', path);
      } catch {
        // They are asked for again the next time.
      }
    },
  };
}
