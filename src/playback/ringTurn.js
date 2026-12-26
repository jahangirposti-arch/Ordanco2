/**
 * How far each half of the mini player's ring is turned, in degrees, when the song is `fraction` of the way. Each half
 * shows, through a window as wide as half the ring, an arc of half a turn that ends where the song is: the first window has
 * the way from the top down to the foot, and the second one the way back up.
 * @param {number} fraction
 */
export function ringTurn(fraction) {
  'worklet';
  const along = Math.min(1, Math.max(0, fraction)) * 360;
  // At rest the arc goes from half past ten to half past four (see CoverRing).
  return { first: Math.min(along, 180) - 135, second: Math.max(along, 180) - 135 };
}
