import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { app, nativeImage } from 'electron';

/**
 * Draws the icon of the app for Windows, from the one of the phones, in the sizes Windows asks for. Electron runs it, because it
 * knows how to resize a picture: `electron icon.mjs <icon.png> <icon.ico>`.
 */
const [source, target] = process.argv.slice(-2);
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
// A phone rounds the corners of an icon by itself. Windows leaves it as it comes.
const roundness = .225;

/** How much of a pixel is inside a square with round corners, from 0 to 1. */
function coverage(x, y, size, radius) {
  const dx = Math.max(radius - (x + .5), x + .5 - (size - radius), 0);
  const dy = Math.max(radius - (y + .5), y + .5 - (size - radius), 0);
  return Math.min(1, Math.max(0, radius + .5 - Math.hypot(dx, dy)));
}

function picture(image, size) {
  const small = image.resize({ width: size, height: size, quality: 'best' });
  const bitmap = small.toBitmap();
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const inside = coverage(x, y, size, size * roundness);
      // The colours of the bitmap are already multiplied by how opaque they are, so the four go down together.
      for (let channel = 0; channel < 4; channel += 1) bitmap[(y * size + x) * 4 + channel] *= inside;
    }
  }
  return nativeImage.createFromBitmap(bitmap, { width: size, height: size }).toPNG();
}

/** An .ico file is a list of pictures with a small table before them. */
function icon(pictures) {
  const table = Buffer.alloc(6 + pictures.length * 16);
  table.writeUInt16LE(1, 2);
  table.writeUInt16LE(pictures.length, 4);
  let offset = table.length;
  pictures.forEach(({ size, png }, index) => {
    const at = 6 + index * 16;
    table[at] = table[at + 1] = size % 256;
    table.writeUInt16LE(1, at + 4);
    table.writeUInt16LE(32, at + 6);
    table.writeUInt32LE(png.length, at + 8);
    table.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([table, ...pictures.map(({ png }) => png)]);
}

app.disableHardwareAcceleration();
app.whenReady().then(() => {
  const image = nativeImage.createFromPath(source);
  if (image.isEmpty()) throw new Error('No se pudo leer ' + source);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, icon(sizes.map(size => ({ size, png: picture(image, size) }))));
  app.exit(0);
}).catch(error => {
  console.error(error);
  app.exit(1);
});
