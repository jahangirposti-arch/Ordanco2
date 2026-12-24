/**
 * The geometry of "En reproducción" as a card: the page that fills the screen, the card a finger drags down, and the
 * mini player it becomes. `open` runs from 0 (the mini player) to 1 (the page). Only transforms, radii and opacities
 * come out of here: a smaller card is the same page, scaled and clipped, and nothing is laid out again as it moves.
 */
export const cardRadius = 44;
// How much the card shrinks when it is dragged the whole height of the screen.
const shrink = .22;
// Where a flick comes to rest, as a scroll view decelerates.
const momentum = .499;

/**
 * The mini player as measured in a window of `height`: its `frame` and its `cover`, each `{ x, y, width, height }`. Null
 * when it cannot be one, such as a bar that is off the screen or not laid out yet: the player then slides out below.
 */
export function dockPlace(frame, cover, height, coverCorner = 8) {
  const real = [frame.x, frame.y, frame.width, frame.height].every(Number.isFinite) && frame.width >= 80 && frame.height >= 28 && frame.height <= 140;
  if (!real || frame.y < height * .4 || frame.y > height) return null;
  const inside = cover.width > 0 && cover.x >= frame.x && cover.y >= frame.y && cover.x + cover.width <= frame.x + frame.width
    && cover.y + cover.width <= frame.y + frame.height + 1;
  const size = inside ? cover.width : frame.height - 12;
  return { x: frame.x, y: frame.y, width: frame.width, height: frame.height, radius: 30,
    cover: { x: inside ? cover.x : frame.x + 6, y: inside ? cover.y : frame.y + 6, size, radius: coverCorner } };
}

function mix(from, to, amount) {
  'worklet';
  return from + (to - from) * amount;
}

/**
 * Where the card is. `pull` is the drag (`x`, `y`) and the point of the page that was taken (`grabX`, `grabY`), which
 * stays under the finger; `screen` its size; `dock` the mini player's frame in the window, or null when there is none:
 * the card then goes out below. `lift` is how much of the foot of the page is clipped, in points of the page.
 */
export function cardFrame(open, pull, screen, dock) {
  'worklet';
  const { width, height } = screen;
  const down = Math.max(0, pull.y);
  const pulled = 1 - shrink * Math.min(1, down / height);
  // Sideways it only follows once it is clearly going down, so that it leaves the edges of the screen in one piece.
  const left = pull.x * Math.min(1, down / 80) + pull.grabX * (1 - pulled);
  const top = down + pull.grabY * (1 - pulled);
  const corner = cardRadius * Math.min(1, down / 36);
  const away = 1 - open;
  const rest = dock ? dock.width / width : .92;
  const restRadius = dock ? Math.min(dock.radius, dock.height / 2) / rest : cardRadius;
  const edge = Math.min(1, Math.max(0, away / .08));
  return {
    left: mix(left, dock ? dock.x : width * .04, away),
    top: mix(top, dock ? dock.y : height * 1.04, away),
    scale: mix(pulled, rest, away),
    lift: dock ? Math.max(0, height - dock.height / rest) * away : 0,
    radius: Math.max(corner * open, edge * mix(restRadius, cardRadius, Math.min(1, Math.max(0, open) / .5))),
  };
}

/**
 * The cover on its way between the page and the mini player, in points of the card: `from` is the square it fills in the
 * page (`x`, `y`, `size`, `radius`) and `dock.cover` the small one, in the window. `scale` is relative to `from.size`.
 */
export function coverFrame(open, from, screen, dock) {
  'worklet';
  const away = 1 - open;
  const rest = dock.width / screen.width;
  const size = mix(from.size, dock.cover.size / rest, away);
  const scale = size / from.size;
  return {
    x: mix(from.x, (dock.cover.x - dock.x) / rest, away),
    y: mix(from.y, (dock.cover.y - dock.y) / rest, away),
    scale,
    radius: mix(from.radius, dock.cover.radius / rest, away) / scale,
  };
}

/**
 * How the cover of the page is moved, about its own centre, to lie exactly under the one that flies (`at`, see coverFrame).
 * One dissolves into the other on the way, and only a single cover is ever seen.
 */
export function underCover(at, from) {
  'worklet';
  const grown = from.size * (at.scale - 1) / 2;
  return { x: at.x - from.x + grown, y: at.y - from.y + grown, scale: at.scale };
}

/** Whether letting go here closes the player: by where the drag would come to rest, unless it is thrown back up. */
export function dismisses(distance, velocity, height) {
  'worklet';
  if (distance <= 0 || velocity < -250) return false;
  return distance + velocity * momentum > height * .25;
}

/** The speed of the finger (points per second) as the speed of `open`, for the card to leave as fast as it was thrown. */
export function thrownVelocity(velocity, top, dock, screen) {
  'worklet';
  const way = Math.max(140, (dock ? dock.y : screen.height) - top);
  return -Math.min(12, Math.max(0, velocity) / way);
}
