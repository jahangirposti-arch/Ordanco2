import { songAt } from './songRows.js';

/**
 * Songs carried with the mouse: to a playlist, to the favourites, to the queue or to another place of their own list. What takes
 * them says so with `data-drop` ('queue', 'saved', 'new', 'playlist:ID'), and a list that can be put in order with `data-reorder`.
 * It goes by the pointer and not by the dragging of a page, whose picture under the pointer nobody can draw.
 * @typedef {{ to: string } | { list: string, before: string | null }} Aim
 */
// How far the pointer goes with the button down before a click is something carried.
const reach = 7;
// Near the edge of a list it goes on by itself.
const edge = 44;
const quickest = 16;

/** @param {Element | null} node */
function scrollerAt(node) {
  for (let at = node; at; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

function drawCarried(title, cover, count) {
  const card = document.createElement('div');
  card.className = 'ondarco-carried';
  card.setAttribute('aria-hidden', 'true');
  const words = document.createElement('div');
  const name = document.createElement('b');
  name.textContent = title;
  const says = document.createElement('span');
  words.append(name, says);
  if (cover) {
    const picture = document.createElement('img');
    picture.src = cover;
    card.append(picture);
  }
  card.append(words);
  if (count > 1) {
    const badge = document.createElement('i');
    badge.textContent = String(count);
    card.append(badge);
  }
  document.body.append(card);
  return { card, says };
}

/**
 * `carry` gives the songs that go with the one that is taken, `tell` what letting them go would do, `drop` does it, and `wheel` is
 * the wheel of the mouse pressed on a song. Gives what stops it.
 * @param {{ carry: (track: any) => any[], tell: (aim: Aim | null) => string, drop: (aim: Aim, tracks: any[]) => void, wheel: (track: any) => void }} does
 */
export function watchSongs({ carry, tell, drop, wheel }) {
  /** @type {any} */
  let held = null;
  /** @type {{ card: HTMLElement, says: HTMLElement, tracks: any[] } | null} */
  let carried = null;
  /** @type {HTMLElement | null} */
  let spot = null;
  /** @type {HTMLElement | null} */
  let line = null;
  /** @type {Aim | null} */
  let aim = null;
  let frame = 0;
  const pointer = { x: 0, y: 0 };

  const mark = (/** @type {HTMLElement | null} */ next) => {
    if (next === spot) return;
    if (spot) delete spot.dataset.dropOver;
    spot = next;
    if (spot) spot.dataset.dropOver = '';
  };
  const hideLine = () => {
    line?.remove();
    line = null;
  };
  /** Where they would go in their own list: over the half of a row that is nearer. */
  const between = (/** @type {Element | null} */ under) => {
    const list = /** @type {HTMLElement | null} */ (under?.closest('[data-reorder]') ?? null);
    const over = list?.dataset.reorder === held.list ? songAt(under) : null;
    if (!over || over.order !== held.order) return null;
    const place = over.node.getBoundingClientRect();
    const after = pointer.y > place.top + place.height / 2;
    const index = held.order.findIndex(entry => entry.id === over.track.id) + (after ? 1 : 0);
    if (!line) {
      line = document.createElement('div');
      line.className = 'ondarco-between';
      document.body.append(line);
    }
    line.style.left = place.left + 'px';
    line.style.width = place.width + 'px';
    line.style.top = (after ? place.bottom : place.top) - 1 + 'px';
    return { list: held.list, before: held.order[index]?.id ?? null };
  };
  const look = () => {
    if (!carried) return;
    const under = document.elementFromPoint(pointer.x, pointer.y);
    const place = /** @type {HTMLElement | null} */ (under?.closest('[data-drop]') ?? null);
    mark(place);
    aim = place ? { to: String(place.dataset.drop) } : held.list ? between(under) : null;
    if (!aim || place) hideLine();
    carried.says.textContent = tell(aim);
    carried.card.toggleAttribute('data-taken', aim !== null);
    // It stays inside of the window, on whichever side of the pointer there is room.
    const { offsetWidth, offsetHeight } = carried.card;
    const x = pointer.x + 16 + offsetWidth > innerWidth ? pointer.x - 12 - offsetWidth : pointer.x + 16;
    const y = pointer.y + 14 + offsetHeight > innerHeight ? pointer.y - 10 - offsetHeight : pointer.y + 14;
    carried.card.style.transform = `translate(${Math.max(4, x)}px, ${Math.max(4, y)}px)`;
  };
  const goOn = () => {
    frame = 0;
    if (!carried) return;
    const box = scrollerAt(document.elementFromPoint(pointer.x, pointer.y));
    if (box) {
      const { top, bottom } = box.getBoundingClientRect();
      const near = pointer.y < top + edge ? (pointer.y - top - edge) / edge : pointer.y > bottom - edge ? (pointer.y - bottom + edge) / edge : 0;
      const before = box.scrollTop;
      if (near) box.scrollTop += Math.max(-1, Math.min(1, near)) * quickest;
      if (box.scrollTop !== before) look();
    }
    frame = requestAnimationFrame(goOn);
  };
  const end = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    held = null;
    aim = null;
    mark(null);
    hideLine();
    if (!carried) return;
    carried.card.remove();
    carried = null;
    delete document.documentElement.dataset.carrying;
  };

  const press = event => {
    if (event.pointerType !== 'mouse') return;
    const row = songAt(event.target);
    if (!row) return;
    // The strip under a row is for a finger (SwipeRow, in MusicRows.js): it does not hear of the mouse.
    event.stopPropagation();
    if (event.button !== 0) return;
    held = { ...row, x: event.clientX, y: event.clientY, list: /** @type {HTMLElement | null} */ (row.node.closest('[data-reorder]'))?.dataset.reorder ?? null };
  };
  const move = event => {
    if (!held) return;
    if (!(event.buttons & 1)) { end(); return; }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (!carried) {
      if (Math.hypot(pointer.x - held.x, pointer.y - held.y) < reach) return;
      const tracks = carry(held.track);
      if (!tracks.length) { held = null; return; }
      carried = { ...drawCarried(tracks.length > 1 ? `${tracks.length} canciones` : held.track.title, held.node.querySelector('img')?.currentSrc, tracks.length), tracks };
      document.documentElement.dataset.carrying = '';
      frame = requestAnimationFrame(goOn);
    }
    look();
  };
  /** Letting go of something is not a click on what is under it. */
  const swallow = event => {
    event.stopPropagation();
    event.preventDefault();
  };
  const release = () => {
    if (!carried) { held = null; return; }
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, true), 0);
    const { tracks } = carried;
    const to = aim;
    end();
    if (to) drop(to, tracks);
  };
  const key = event => {
    if (event.key !== 'Escape' || !carried) return;
    event.preventDefault();
    event.stopPropagation();
    end();
  };
  // The window that is left, and not the button in it that had the keyboard.
  const away = event => { if (event.target === window) end(); };
  // The wheel, pressed, would start to scroll the page with the mouse.
  const wheelDown = event => { if (event.button === 1 && songAt(event.target)) event.preventDefault(); };
  const wheelUp = event => {
    const row = event.button === 1 ? songAt(event.target) : null;
    if (!row) return;
    event.preventDefault();
    wheel(row.track);
  };
  /** @type {[string, (event: any) => void][]} */
  const listeners = [['pointerdown', press], ['pointermove', move], ['pointerup', release], ['pointercancel', end], ['keydown', key], ['mousedown', wheelDown], ['auxclick', wheelUp], ['blur', away]];
  for (const [name, listener] of listeners) window.addEventListener(name, listener, true);
  return () => {
    end();
    for (const [name, listener] of listeners) window.removeEventListener(name, listener, true);
  };
}
