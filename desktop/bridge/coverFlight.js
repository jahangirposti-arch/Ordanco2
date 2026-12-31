/**
 * The cover that was clicked goes from its tile to the head of the page that opens, over it, and back to its tile when that page
 * leaves. There is one cover and it is never in two places: the tile and the picture of the page wait out of sight meanwhile.
 *
 * Chromium moves it by itself (only a transform and an opacity), so it goes on evenly while the script draws the page.
 */
const curve = 'cubic-bezier(.32, .72, 0, 1)';
const going = { duration: 420, easing: curve, fill: 'forwards' };
// By then there is so little of the way left that it can be dissolving already.
const nearly = 290;
const melting = { duration: 200, easing: 'ease-out', fill: 'forwards' };
// The way back is the same the other way round: the picture of the page, whose edges are dissolved in it, is a cover again, and then
// it goes. It is there before the page is taken off (app/RouteScreen.js).
const lifting = { duration: 60, easing: 'ease-out', fill: 'forwards' };
const coming = { delay: 40, duration: 320, easing: curve, fill: 'both' };
// The picture of the page is another one, larger, which may still be on its way: the cover waits for it in its place this long.
const patience = 900;
// And this long, in its tile, for its own copy to be painted.
const developing = 80;
// Under the page that has gone up over it, the picture is no place to come from. Its veil tells (ImmersivePage).
const buried = .4;

/** What draws a box `width` wide, at the corner of `ground`, where `spot` is. */
export const flightTo = (spot, ground, width) => `translate(${spot.left - ground.left}px, ${spot.top - ground.top}px) scale(${spot.width / width})`;

/** Whether at least half of a tile is seen in the page it is in. */
export function inReach(spot, ground) {
  const across = Math.min(spot.right, ground.right) - Math.max(spot.left, ground.left);
  const down = Math.min(spot.bottom, ground.bottom) - Math.max(spot.top, ground.top);
  return spot.width >= 40 && across >= spot.width * .5 && down >= spot.height * .5;
}

export class CoverFlight {
  /**
   * @param {HTMLElement} box an empty one, as large as the tile, at the corner of what the page fills, which is its parent
   * @param {HTMLElement} tile
   */
  constructor(box, tile) {
    this.box = box;
    this.tile = tile;
    this.ground = /** @type {HTMLElement} */ (box.parentElement);
    this.width = box.offsetWidth;
    this.radius = getComputedStyle(box).borderTopLeftRadius;
    this.hidden = new Set();
    this.shows = '';
    this.flight = /** @type {Animation | null} */ (null);
    this.landing = /** @type {any} */ (undefined);
    this.flying = false;
    this.returning = false;
    this.over = false;
    this.hurried = false;
    this.hurry = () => { this.hurried = true; };
  }

  /** The head of the page, where its picture is. */
  head() {
    return /** @type {HTMLElement | null} */ (this.ground.querySelector('[data-landing]'));
  }

  /** What flies is a copy of what the tile shows. Gives when its pictures can be painted. */
  copy() {
    const cover = /** @type {HTMLElement} */ (this.tile.cloneNode(true));
    const pictures = [...cover.querySelectorAll('img')];
    const shows = pictures.map(picture => picture.src).join(' ') + cover.textContent;
    // The way back is of the same one, or of another if it was changed meanwhile.
    if (shows === this.shows) return Promise.resolve();
    this.shows = shows;
    cover.style.visibility = '';
    for (const canvas of cover.querySelectorAll('canvas')) canvas.remove();
    for (const picture of pictures) {
      picture.loading = 'eager';
      picture.decoding = 'sync';
    }
    this.box.replaceChildren(cover);
    // The corners are those of the box, which can be less round as it grows.
    for (const part of /** @type {NodeListOf<HTMLElement>} */ (cover.querySelectorAll('*'))) if (part.offsetWidth === this.width) part.style.borderRadius = '0';
    return Promise.race([Promise.allSettled(pictures.map(picture => picture.decode())), new Promise(resolve => { setTimeout(resolve, developing); })]);
  }

  put(element) {
    return flightTo(element.getBoundingClientRect(), this.ground.getBoundingClientRect(), this.width);
  }

  hide(element) {
    element.style.visibility = 'hidden';
    this.hidden.add(element);
  }

  show(element) {
    element.style.visibility = '';
    this.hidden.delete(element);
  }

  fly(from, to, corners, timing) {
    this.flying = true;
    const flight = this.box.animate([{ transform: from }, { transform: to }], timing);
    // Apart, or Chromium would not move it by itself.
    this.box.animate([{ borderRadius: getComputedStyle(this.box).borderTopLeftRadius }, { borderRadius: corners }], timing);
    this.flight = flight;
    // One that is cut short by the way back never arrives.
    flight.finished.then(() => { if (this.flight === flight) this.flying = false; }, () => {});
  }

  fade(to, timing, next = () => {}) {
    this.box.animate([{ opacity: getComputedStyle(this.box).opacity }, { opacity: to }], timing).finished.then(() => { if (!this.over) next(); }, () => {});
  }

  /** To the page. */
  out() {
    const head = this.head();
    if (!head || !this.width || !inReach(this.tile.getBoundingClientRect(), this.ground.getBoundingClientRect())) return;
    this.hide(head);
    // Who goes down the page at once does not see the cover wait over it.
    this.ground.addEventListener('wheel', this.hurry, { once: true, passive: true });
    this.copy().then(() => {
      if (this.over) return;
      this.hide(this.tile);
      this.fade(1, { duration: 0, fill: 'forwards' });
      this.fly(this.put(this.tile), this.put(head), '0px', going);
      this.landing = setTimeout(() => this.land(performance.now() + patience), nearly);
    });
  }

  /** Gives its place to the picture of the page, as soon as there is one. */
  land(until) {
    if (this.over || this.returning) return;
    const head = this.head();
    const drawn = head?.dataset.landing === 'shown' && [...head.querySelectorAll('img')].every(picture => picture.complete);
    if (!drawn && !this.hurried && performance.now() < until) {
      requestAnimationFrame(() => this.land(until));
      return;
    }
    for (const element of [...this.hidden]) this.show(element);
    this.fade(0, melting);
  }

  /** To its tile, wherever it is by now. Says whether it goes: not when either of the two is out of sight. */
  back() {
    const head = this.head();
    const veil = head?.querySelector('[data-veil]');
    if (!head || !this.flight || (veil && Number(getComputedStyle(veil).opacity) > buried) || !inReach(this.tile.getBoundingClientRect(), this.ground.getBoundingClientRect())) {
      this.end();
      return false;
    }
    this.returning = true;
    clearTimeout(this.landing);
    const from = this.flying ? getComputedStyle(this.box).transform : this.put(head);
    this.copy();
    this.hide(this.tile);
    this.fade(1, lifting, () => this.hide(head));
    this.fly(from, this.put(this.tile), this.radius, coming);
    return true;
  }

  end() {
    this.over = true;
    clearTimeout(this.landing);
    this.ground.removeEventListener('wheel', this.hurry);
    for (const flight of this.box.getAnimations()) flight.cancel();
    for (const element of [...this.hidden]) this.show(element);
  }
}
