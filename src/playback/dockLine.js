/** How far up the round ends of the capsule its line climbs, as a part of the capsule's height. */
export const lineClimb = .3;

// The arc it follows at each end, from the foot of the capsule.
const angle = Math.acos(1 - lineClimb * 2);

/**
 * How much of the width of a capsule its line has covered when the song is `fraction` of the way. The line starts part way
 * up one round end, goes down it, along the foot and up the other: it goes at the same pace on the curves, where it moves
 * less to the side, as on the straight.
 * @param {number} fraction @param {number} width @param {number} height
 */
export function lineReach(fraction, width, height) {
  'worklet';
  const part = Math.min(1, Math.max(0, fraction));
  if (!(height > 0) || width < height) return part;
  const radius = height / 2;
  const arc = radius * angle;
  const flat = width - height;
  const along = part * (arc * 2 + flat);
  const across = along < arc ? radius - radius * Math.sin(angle - along / radius)
    : along <= arc + flat ? radius + along - arc
      : width - radius + radius * Math.sin((along - arc - flat) / radius);
  return across / width;
}
