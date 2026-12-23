/**
 * The cover a page opens from. A tile notes where its cover is as it is tapped, and the page that opens right after grows
 * out of it (RouteScreen), and goes back into it.
 *
 * @typedef {{ x: number, y: number, width: number, height: number, radius: number }} CoverPlace in the window
 * @typedef {{ view: any, cover: React.ReactNode, place: CoverPlace }} Lift
 */

// A page that opens later than this was not opened by that tap.
const fresh = 600;
// Measuring takes less than a frame. If it is ever not answered, the page opens all the same.
const patience = 80;

/** @type {(Lift & { at: number }) | null} */
let lifted = null;

/**
 * A cover as measured in a window of `width` × `height`, or null where a page cannot grow out of it: not laid out, not
 * square, or mostly off the screen.
 * @param {number} radius @returns {CoverPlace | null}
 */
export function coverPlace(x, y, width, height, radius, screen) {
  if (![x, y, width, height].every(Number.isFinite) || width < 40 || Math.abs(width - height) > 2) return null;
  const seenX = Math.min(x + width, screen.width) - Math.max(x, 0);
  const seenY = Math.min(y + height, screen.height) - Math.max(y, 0);
  return seenX < width * .5 || seenY < height * .5 ? null : { x, y, width, height, radius };
}

/** Where a view is now, given to `done`: null when it cannot be told. */
export function measureCover(view, radius, screen, done) {
  if (!view?.measureInWindow) { done(null); return; }
  let told = false;
  const tell = place => {
    if (told) return;
    told = true;
    clearTimeout(late);
    done(place);
  };
  const late = setTimeout(() => tell(null), patience);
  view.measureInWindow((x, y, width, height) => tell(coverPlace(x, y, width, height, radius, screen)));
}

/** Notes the cover that was tapped, drawn by `cover`, and then opens its page with `open`. */
export function liftCover(view, cover, radius, screen, open) {
  measureCover(view, radius, screen, place => {
    lifted = place ? { view, cover, place, at: Date.now() } : null;
    open();
  });
}

/** The cover just tapped, for the page that is opening: only once. @returns {Lift | undefined} */
export function takeLift() {
  const last = lifted;
  lifted = null;
  return last && Date.now() - last.at < fresh ? last : undefined;
}
