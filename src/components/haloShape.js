/**
 * The halo of the profile: a ring of rays round the photo of the listener, one for each day, week or month, as long as what was
 * heard in it. It is open at its foot, where it says the one that is chosen. Angles are in degrees from the top, clockwise.
 */

/** @typedef {'day' | 'week' | 'month'} HaloUnit */

/** How much of the turn is open at the foot. */
const gap = 88;
const turn = 360 - gap;

/** How many rays there are of each kind: what fits in the ring, and what a listener remembers. */
export const haloCounts = Object.freeze({ day: 60, week: 52, month: 12 });

/**
 * The measures of a halo of this size: the photo, where the rays start, how long the longest one is and how thick they are.
 * @param {number} size @param {number} count
 */
export function haloMeasures(size, count) {
  const photo = Math.round(size * .42);
  const inner = Math.round(photo / 2 + size * .045);
  const pitch = 2 * Math.PI * inner * turn / 360 / Math.max(1, count - 1);
  return { photo, inner, longest: Math.floor(size / 2 - inner), thick: Math.round(Math.min(9, Math.max(2.5, pitch * .5)) * 2) / 2 };
}

/** Where a ray points: the oldest one is at the start of the foot, and the latest at its end. @param {number} index @param {number} count */
export const rayAngle = (index, count) => (count < 2 ? 0 : turn * (index / (count - 1) - .5));

/**
 * How long a ray is: what was heard against the most of them all. One without music is a dot, and any with it can be told from that.
 * @param {number} seconds @param {number} peak @param {{ longest: number, thick: number }} measures
 */
export function rayLength(seconds, peak, { longest, thick }) {
  if (!(seconds > 0) || !(peak > 0)) return thick;
  return Math.max(thick * 2.5, Math.round(longest * Math.min(1, seconds / peak) * 2) / 2);
}

/** The ray nearest to a point, measured from the centre of the halo. Under the foot it is the first one or the last. @param {number} x @param {number} y @param {number} count */
export function rayAt(x, y, count) {
  'worklet';
  const angle = Math.atan2(x, -y) * 180 / Math.PI;
  return Math.max(0, Math.min(count - 1, Math.round((angle / turn + .5) * (count - 1))));
}

/** Whether a point is on the rays, and not on the photo nor in what is open at the foot. @param {number} x @param {number} y @param {number} inner @param {number} outer */
export function onRays(x, y, inner, outer) {
  'worklet';
  const far = Math.sqrt(x * x + y * y);
  return far >= inner - 8 && far <= outer + 8 && Math.abs(Math.atan2(x, -y) * 180 / Math.PI) <= turn / 2 + 4;
}

/**
 * The ray that is told of when none is chosen: the latest with music, or the last one of all.
 * @param {{ seconds: number, plays: number }[]} rows
 */
export function latestHeard(rows) {
  for (let index = rows.length - 1; index >= 0; index--) if (rows[index].seconds > 0 || rows[index].plays > 0) return index;
  return rows.length - 1;
}

const day = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' });
const shortDay = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const month = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });
/** @param {string} text */
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What a ray is of, in words. `ago` is how many of its kind have passed since.
 * @param {HaloUnit} unit @param {number} at @param {number} ago
 */
export function rayName(unit, at, ago) {
  if (unit === 'day') return ago === 0 ? 'Hoy' : ago === 1 ? 'Ayer' : capital(day.format(at));
  if (unit === 'week') return ago === 0 ? 'Esta semana' : ago === 1 ? 'La semana pasada' : 'Semana del ' + shortDay.format(at);
  return ago === 0 ? 'Este mes' : capital(month.format(at));
}
