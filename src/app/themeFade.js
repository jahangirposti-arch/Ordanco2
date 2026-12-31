import { requireOptionalNativeModule } from 'expo';
import { durations } from '../theme/tokens.js';

/** @type {{ hold?: () => Promise<boolean>, release?: (duration: number) => Promise<void> } | null} */
const native = requireOptionalNativeModule('FolioOpening');
// The picture is a moment's work. If it is not there by then the theme changes all the same.
const patience = 200;
// A theme that looks the same as the one before draws nothing new, and nobody calls revealTheme.
const unanswered = 350;
let held = false;

/**
 * Changes the theme with `apply` under a picture of the screen as it was, which then dissolves: every colour passes at once, glass
 * and covers too, and nothing is laid out or animated by the app meanwhile. The picture is the system's (modules/folio-opening), it
 * lets touches through, and takes itself away if it is ever forgotten. It is a fade, so it stays with Reduce Motion.
 * @param {() => void} apply
 */
export async function fadeTheme(apply) {
  if (native?.hold && native.release) {
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let late;
    held = await Promise.race([native.hold().catch(() => false), new Promise(resolve => { late = setTimeout(resolve, patience, true); })]);
    clearTimeout(late);
  }
  apply();
  if (held) setTimeout(revealTheme, unanswered);
}

/** The new theme is in place: once it has been drawn, the picture of the one before goes. */
export function revealTheme() {
  if (!held) return;
  held = false;
  requestAnimationFrame(() => requestAnimationFrame(() => { native?.release?.(durations.emphasis).catch(() => {}); }));
}
