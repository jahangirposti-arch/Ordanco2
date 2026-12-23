/**
 * The geometry of the lyrics and the queue inside "En reproducción": the cover leaves its place for a small one at the top,
 * beside the title, and they open under it. `open` runs from 0 (the cover) to 1 (the lyrics or the queue). Only transforms,
 * radii and opacities come out of here: nothing is laid out again as it moves.
 */

/** How the cover travels: quick to leave the finger and without going past its place. */
export const paneSpring = { duration: 440, dampingRatio: 1 };

/**
 * The cover on its way: `from` is the square it fills over the controls and `to` the small one, both `{ x, y, size, radius }`
 * in the same points. It is drawn at `drawn` points, which `scale` and `radius` are relative to.
 */
export function paneCoverFrame(open, from, to, drawn) {
  'worklet';
  const mix = (start, end) => start + (end - start) * open;
  const size = mix(from.size, to.size);
  const scale = drawn > 0 ? size / drawn : 0;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), scale, radius: scale > 0 ? mix(from.radius, to.radius) / scale : 0 };
}

/** The square a framed cover fills in the middle of its `area` (`x`, `y`, `width`, `height`), smaller while the music is paused. */
export function restingCover(area, size, rest, radius) {
  'worklet';
  const drawn = size * rest;
  return { x: area.x + (area.width - drawn) / 2, y: area.y + (area.height - drawn) / 2, size: drawn, radius: radius * rest };
}
