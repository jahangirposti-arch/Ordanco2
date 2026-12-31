import { flushSync } from 'react-dom';

/**
 * Changes the theme with `apply`, and the window dissolves from one to the other by itself (its time is in desktop/bridge/surface.js).
 * One that is asked for half way takes over from the one before.
 * @param {() => void} apply
 */
export function fadeTheme(apply) {
  const page = /** @type {any} */ (document);
  if (!page.startViewTransition || document.hidden) { apply(); return; }
  const change = page.startViewTransition(() => { flushSync(apply); });
  // Cut short by another one, or by a window that is hidden: the theme has changed all the same.
  change.ready.catch(() => {});
  change.finished.catch(() => {});
}

export function revealTheme() {}
