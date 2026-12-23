/**
 * How much of a row of a list is seen, from 0 to 1, where the list runs into something that is not opaque and cannot cover
 * it: a row is gone by the time its foot reaches `bottom`, after fading over `fade` points, and fades over `topFade` once its
 * head has passed `top`, sooner than the edge can be seen cutting it. `y` is where the row starts in the view.
 */
export function edgeFade(y, height, top, bottom, fade, topFade = fade) {
  'worklet';
  if (fade <= 0 || topFade <= 0) return 1;
  const above = 1 + (y - top) / topFade;
  const below = (bottom - y - height) / fade;
  return Math.max(0, Math.min(1, above, below));
}
