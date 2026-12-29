import { windows } from '../app/windows.js';

/**
 * The keys and the wheel of a computer while Descubrir is over the app: the ones that move the music are for its songs, and the arrows
 * and the wheel go from one to the next. On a phone it does nothing.
 */

/** @type {((type: string) => boolean) | null} */
let taker = null;
/** Whether a key of the app (src/app/shortcuts.js) has been taken by what is over it. @param {string} type */
export const takenKey = type => Boolean(taker?.(type));

const steps = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
// A turn of the wheel is one song, however many clicks it has.
const wheelRest = 480;
const wheelLeast = 12;
/** Whether a sheet is open over the page, which is a window of its own too. */
const covered = () => document.querySelectorAll('[aria-modal="true"]').length > 1;

/**
 * @param {{ take: (type: string) => boolean, step: (delta: number) => void, leave: () => void }} does `take` gets a key by its name and says whether it was for it
 * @returns {() => void} lets go of them
 */
export function takeKeys({ take, step, leave }) {
  taker = take;
  const release = () => { if (taker === take) taker = null; };
  if (!windows) return release;
  let turned = 0;
  let closing = false;
  const press = event => {
    if (event.key === 'Escape') closing = !covered();
    const delta = steps[event.key];
    if (!delta || event.defaultPrevented || event.ctrlKey || event.altKey || event.shiftKey || covered()) return;
    event.preventDefault();
    step(delta);
  };
  // The one that closes a sheet does not close the page under it too. The way back of a mouse is an Escape without its press.
  const lift = event => {
    if (event.key !== 'Escape') return;
    if (closing || (!event.isTrusted && !covered())) leave();
    closing = false;
  };
  const wheel = event => {
    if (covered()) return;
    event.preventDefault();
    if (Math.abs(event.deltaY) < wheelLeast || Date.now() - turned < wheelRest) return;
    turned = Date.now();
    step(Math.sign(event.deltaY));
  };
  window.addEventListener('keydown', press);
  document.addEventListener('keyup', lift);
  window.addEventListener('wheel', wheel, { passive: false });
  return () => {
    release();
    window.removeEventListener('keydown', press);
    document.removeEventListener('keyup', lift);
    window.removeEventListener('wheel', wheel);
  };
}
