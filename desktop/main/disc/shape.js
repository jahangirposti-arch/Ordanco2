/**
 * The record that floats over the other programs, as a drawing: the two arcs of the logo, in a square of `box` units. Along the
 * outer one goes the song, and along the inner one the volume.
 */
export const box = 200;
const middle = box / 2;
export const song = Object.freeze({ radius: 94, from: 85, sweep: 295 });
export const level = Object.freeze({ radius: 83, from: 295, sweep: 245 });
export const coverRadius = 75;
const rims = [88.5, 78];

const round = value => Math.round(value * 100) / 100;
const pointAt = (radius, angle) => {
  const turn = angle * Math.PI / 180;
  return [round(middle + radius * Math.sin(turn)), round(middle - radius * Math.cos(turn))];
};

/** The path of an arc. @param {typeof song} arc */
export function arcPath({ radius, from, sweep }) {
  return `M${pointAt(radius, from).join(' ')}A${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} 1 ${pointAt(radius, from + sweep).join(' ')}`;
}

/** What is at a point of the square: one of the arcs, the cover, or nothing. @param {number} x @param {number} y */
export function partAt(x, y) {
  const distance = Math.hypot(x - middle, y - middle);
  if (distance > middle + 4) return null;
  if (distance <= coverRadius) return 'cover';
  return distance >= rims[0] ? 'song' : distance >= rims[1] - 2 ? 'level' : 'cover';
}

/** How far along an arc a point is, from 0 to 1. In the gap it is the end that is closer. @param {typeof song} arc @param {number} x @param {number} y */
export function momentAt({ from, sweep }, x, y) {
  const angle = Math.atan2(x - middle, middle - y) * 180 / Math.PI;
  const along = (((angle - from) % 360) + 360) % 360;
  if (along <= sweep) return along / sweep;
  return along - sweep < (360 - sweep) / 2 ? 1 : 0;
}

/**
 * A circle as the rows Windows cuts a window by: what is out of them belongs to whatever is behind, also for the mouse.
 * @param {number} size @param {number} [step] how tall each row is
 */
export function circle(size, step = 2) {
  const radius = size / 2;
  const rows = [];
  for (let y = 0; y < size; y += step) {
    const half = Math.sqrt(Math.max(0, radius ** 2 - (y + step / 2 - radius) ** 2));
    const x = Math.floor(radius - half);
    if (size - 2 * x > 0) rows.push({ x, y, width: size - 2 * x, height: Math.min(step, size - y) });
  }
  return rows;
}

const near = 26;
/**
 * Where it stays once it is let go: whole inside the screen, and against its edge if it was left close to it.
 * @param {{ x: number, y: number }} place @param {number} size @param {{ x: number, y: number, width: number, height: number }} area
 */
export function settled({ x, y }, size, area) {
  const along = (at, start, room) => {
    const last = start + room - size;
    return at < start + near ? start : at > last - near ? Math.max(start, last) : at;
  };
  return { x: Math.round(along(x, area.x, area.width)), y: Math.round(along(y, area.y, area.height)) };
}
