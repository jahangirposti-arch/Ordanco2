/**
 * What a sideways swipe over the cover asks for when the finger lifts: 1 the next song, -1 the previous one, 0 neither.
 * A flick (faster than `flick` points per second) decides by where it is going: one back against the drag returns to the
 * song instead of changing it. A slow drag decides by how far it went (`distance`).
 */
export function swipeTurn(translation, velocity, distance, flick) {
  'worklet';
  const fast = Math.abs(velocity) > flick;
  if (fast && translation * velocity < 0) return 0;
  if (!fast && Math.abs(translation) <= distance) return 0;
  return translation < 0 ? 1 : translation > 0 ? -1 : 0;
}
