/**
 * Which part of a square cover to show in a window that is much wider than it is tall: only a strip of it fits, and it has to be the one
 * with the faces and what there is to see, over the controls and not under them.
 */
export const aimSide = 48;
// How much of what is seen at each height of the window counts, from its top to its foot: past the middle come the controls.
const seen = [[0, .1], [.07, .7], [.14, 1], [.42, 1], [.56, .45], [.7, .12], [1, .04]];
// The colour of a skin counts this much beside the detail of the picture, which is some tenths where there is a lot of it.
const skinWorth = .34;
// A person whose head is over the strip is worse than nothing: what is of skin up there counts a little against it, as a wall may have that colour too.
const beheaded = -.3;
const steps = 20;
// Between two strips that say the same, the one nearer to this height is chosen: people are over the middle of the covers.
const usual = .3;
const leaning = .22;

/** @param {number} height from 0 to 1 */
function weightAt(height) {
  if (height <= 0 || height >= 1) return 0;
  const next = seen.findIndex(([at]) => at >= height);
  const [[from, low], [to, high]] = [seen[next - 1], seen[next]];
  return low + (high - low) * (height - from) / (to - from);
}

/**
 * How much there is to see in each row of a picture, the sum of all being 1, and the part of it that is skin.
 * @param {ArrayLike<number>} pixels RGBA, of `side` by `side` @param {number} [side]
 */
export function rowsOfInterest(pixels, side = aimSide) {
  const light = new Float32Array(side * side);
  const skin = new Uint8Array(side * side);
  for (let at = 0; at < side * side; at++) {
    const [r, g, b] = [pixels[at * 4], pixels[at * 4 + 1], pixels[at * 4 + 2]];
    light[at] = (r * .299 + g * .587 + b * .114) / 255;
    const red = 128 + r * .5 - g * .419 - b * .081;
    const blue = 128 - r * .169 - g * .331 + b * .5;
    skin[at] = Number(light[at] > .16 && light[at] < .94 && red > 139 && red < 174 && blue > 80 && blue < 125);
  }
  const rows = Array.from({ length: side }, (_, y) => {
    let all = 0;
    let people = 0;
    for (let x = 0; x < side - 1; x++) {
      const at = y * side + x;
      const detail = Math.abs(light[at + 1] - light[at]) + (y < side - 1 ? Math.abs(light[at + side] - light[at]) : 0);
      // What is at the sides is less often what the picture is of.
      const place = 1 - .6 * Math.abs(x / side - .5) * 2;
      people += place * skin[at] * skinWorth;
      all += place * (Math.min(.5, detail) + skin[at] * skinWorth);
    }
    return [all, people];
  });
  const total = rows.reduce((sum, [all]) => sum + all, 0) || 1;
  return rows.map(([all, people]) => [all / total, people / total]);
}

/**
 * Where the strip goes, from 0 (the top of the picture) to 1 (its foot), as `contentPosition` takes it, in steps so that a window that
 * changes its size does not move it all the time.
 * @param {number[][] | null | undefined} rows what rowsOfInterest gives @param {number} strip how much of the height of the picture is seen, from 0 to 1
 */
export function coverAim(rows, strip) {
  if (!rows?.length || !(strip > 0) || strip >= 1) return .5;
  let best = { aim: .5, worth: -Infinity };
  for (let step = 0; step <= steps; step++) {
    const aim = step / steps;
    const top = (1 - strip) * aim;
    const worth = rows.reduce((sum, [all, people], y) => {
      const height = ((y + .5) / rows.length - top) / strip;
      return sum + (height < 0 ? people * beheaded : all * weightAt(height));
    }, 0) - leaning * Math.abs(aim - usual);
    if (worth > best.worth + 1e-9) best = { aim, worth };
  }
  return best.aim;
}
