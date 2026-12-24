import { useInsertionEffect, useState } from 'react';

/** Functions that never change, each of which calls the last one kept under its name. */
export function steadyHandlers(handlers) {
  let latest = handlers;
  return {
    keep(next) { latest = next; },
    steady: Object.fromEntries(Object.keys(handlers).map(name => [name, (...args) => latest[name](...args)])),
  };
}

/**
 * What the app does when something is pressed, for the screens that are given it: the functions are the same ones for the
 * whole life of the component, and each does what the last one given under its name does. Without this, every song,
 * every pause and every letter typed would hand all the screens new functions, and all of them would be drawn again.
 *
 * Only for what is called by a touch, an effect or an answer, never while drawing: a screen that shows what a function
 * says would not hear of the change.
 * @template {Record<string, (...args: any[]) => any>} Handlers
 * @param {Handlers} handlers always with the same names
 * @returns {Handlers}
 */
export function useHandlers(handlers) {
  const [held] = useState(() => steadyHandlers(handlers));
  // Before any other effect, so that an effect of a screen inside already calls the new one.
  useInsertionEffect(() => held.keep(handlers));
  return /** @type {Handlers} */ (held.steady);
}
