/**
 * How the cover of Now Playing moves while its song plays: a slow camera over the picture that pushes in, wanders and
 * turns a little, the light that crosses it now and then, and the tilt of the framed cover. It follows a clock, not the
 * sound, so nothing here pretends to react to the music. `clock` counts laps and never goes back, `life` goes from 0 (still,
 * exactly as it was drawn) to 1, and `seed` gives each song a path of its own.
 */
export const lap = 26_000;
const circle = Math.PI * 2;
const degree = Math.PI / 180;
// The furthest the picture turns.
const sway = 1.3;
// The light crosses twice in every lap, and takes this part of each half.
const crossing = .2;

/** A number from 0 to 1 that is always the same for a song. */
export function coverSeed(id) {
  let hash = 2166136261;
  for (const letter of String(id ?? '')) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  return (hash >>> 0) / 4294967296;
}

/**
 * Where the camera is over a picture of `width` × `height`, for the transform translate, rotate, scale. It never wanders
 * further than its zoom allows, so no edge of the picture is ever seen. `sideways` (a still from a video) only moves from
 * side to side, so the black bands above and below it stay outside.
 */
export function coverPose(clock, seed, life, width, height, sideways = false) {
  'worklet';
  const angle = circle * (clock + seed);
  const way = seed < .5 ? 1 : -1;
  const rotate = sideways ? 0 : life * sway * way * Math.sin(angle + 1.1);
  const zoom = 1 + life * (.06 + .12 * (.5 - .5 * Math.cos(angle + 2.2)));
  const turned = Math.abs(Math.sin(rotate * degree));
  const straight = Math.cos(rotate * degree);
  // What is left over on each side once the turned picture has covered its frame.
  const roomX = Math.max(0, (width * zoom - width * straight - height * turned) / 2);
  const roomY = Math.max(0, (height * zoom - height * straight - width * turned) / 2);
  return {
    x: way * Math.sin(angle) * roomX * .92,
    y: sideways ? 0 : Math.sin(angle * 2 + seed * circle) * roomY * .92,
    rotate,
    zoom,
  };
}

/** The tilt of the framed cover, in degrees, as if it were held in the hand. */
export function coverTilt(clock, seed, life) {
  'worklet';
  const angle = circle * (clock + seed);
  return { x: life * 3 * Math.sin(angle * 2 + .6), y: life * 5 * Math.cos(angle) };
}

/** How far across the light is, from 0 to 1, or -1 while there is none. */
export function coverLight(clock) {
  'worklet';
  const half = clock * 2 - Math.floor(clock * 2);
  return half < crossing ? half / crossing : -1;
}
