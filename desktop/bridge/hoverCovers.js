import { followPointer, LivingCover } from './livingCover.js';

/**
 * The cover under the pointer comes alive, wherever it is: an album, a playlist or a song of a shelf. It is one alone, which
 * goes from one cover to the next.
 */
// The pointer rests on it this long: it does not follow one that is only passing.
const patience = 130;
const smallest = 104;
const fading = 240;

let living = null;
let host = null;
let stop = null;
let timer = 0;
let allowed = true;

/** The cover that `target` belongs to and the pictures it is made of, or null. */
function coverAt(target) {
  const holder = target instanceof Element ? target.closest('[role="button"], [role="link"], [data-cover]') : null;
  if (!holder || holder.querySelector('.ondarco-living:not([data-roams])')) return null;
  const pictures = [...holder.querySelectorAll('img')].map(image => ({ image, box: image.getBoundingClientRect() }))
    .filter(({ image, box }) => box.width >= smallest / 2.2 && box.height >= smallest / 2.2 && image.complete && image.naturalWidth && image.currentSrc);
  if (!pictures.length || pictures.length > 4) return null;
  const left = Math.min(...pictures.map(({ box }) => box.left));
  const top = Math.min(...pictures.map(({ box }) => box.top));
  const width = Math.max(...pictures.map(({ box }) => box.right)) - left;
  const height = Math.max(...pictures.map(({ box }) => box.bottom)) - top;
  if (width < smallest || Math.abs(width - height) > 6) return null;
  // The last box that is no larger than its pictures: it has their corners.
  let place = pictures[0].image.parentElement;
  while (place?.parentElement && place.parentElement !== holder) {
    const box = place.parentElement.getBoundingClientRect();
    if (box.width > width + 2 || box.height > height + 2) break;
    place = place.parentElement;
  }
  if (!place || place.getBoundingClientRect().width < width - 2) return null;
  const parts = pictures.map(({ image, box }) => ({ address: image.currentSrc, x: (box.left - left) / width, y: (box.top - top) / height, width: box.width / width, height: box.height / height }));
  return { holder, place, parts };
}

function leave() {
  clearTimeout(timer);
  if (!host) return;
  host = null;
  stop?.();
  stop = null;
  living.live(false);
  living.point();
  delete living.canvas.dataset.shown;
  const { canvas } = living;
  timer = setTimeout(() => {
    living.hide();
    canvas.remove();
  }, fading);
}

function enter({ holder, place, parts }) {
  if (!holder.isConnected) return;
  clearTimeout(timer);
  stop?.();
  living ??= new LivingCover();
  living.canvas.dataset.roams = '';
  living.hide();
  host = holder;
  place.append(living.canvas);
  living.show(parts, parts.map(part => part.address).join('|'));
  living.live(true);
  stop = followPointer(holder, living);
}

/** @param {boolean} on */
export function allowHoverCovers(on) {
  allowed = on;
  if (!on) leave();
}

export function startHoverCovers() {
  document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || !allowed) return;
    if (host?.contains(/** @type {Node} */ (event.target))) return;
    leave();
    const found = coverAt(event.target);
    if (!found) return;
    clearTimeout(timer);
    timer = setTimeout(enter, patience, found);
  }, { passive: true });
  document.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);
}
