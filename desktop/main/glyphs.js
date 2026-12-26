import { nativeImage } from 'electron';

// Drawn on a square of 16 units: the buttons under the picture of the window in the taskbar.
const shapes = {
  play: [[[4, 2.5], [13, 8], [4, 13.5]]],
  pause: [[[3.6, 2.6], [6.8, 2.6], [6.8, 13.4], [3.6, 13.4]], [[9.2, 2.6], [12.4, 2.6], [12.4, 13.4], [9.2, 13.4]]],
  next: [[[2.6, 3], [10.6, 8], [2.6, 13]], [[11, 3], [13.2, 3], [13.2, 13], [11, 13]]],
  previous: [[[13.4, 3], [5.4, 8], [13.4, 13]], [[2.8, 3], [5, 3], [5, 13], [2.8, 13]]],
};
const samples = 4;

const inside = (points, x, y) => {
  let found = false;
  for (let at = 0, before = points.length - 1; at < points.length; before = at++) {
    const [ax, ay] = points[at];
    const [bx, by] = points[before];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) found = !found;
  }
  return found;
};

function bitmap(shape, size, [red, green, blue]) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let covered = 0;
      for (let at = 0; at < samples * samples; at++) {
        const px = (x + (at % samples + .5) / samples) * 16 / size;
        const py = (y + (Math.floor(at / samples) + .5) / samples) * 16 / size;
        if (shape.some(points => inside(points, px, py))) covered++;
      }
      const alpha = covered / (samples * samples);
      pixels.set([blue * alpha, green * alpha, red * alpha, 255 * alpha].map(Math.round), (y * size + x) * 4);
    }
  }
  return pixels;
}

/** One of the glyphs as an image for Windows, in white over a dark taskbar and in ink over a light one. @param {boolean} dark */
export function glyph(name, dark) {
  const ink = dark ? [255, 255, 255] : [24, 32, 32];
  const image = nativeImage.createEmpty();
  for (const scale of [1, 1.5, 2]) {
    const size = 16 * scale;
    image.addRepresentation({ scaleFactor: scale, width: size, height: size, buffer: bitmap(shapes[name], size, ink) });
  }
  return image;
}
