import wasm from 'zxing-wasm/reader/zxing_reader.wasm';

/**
 * Reads QR codes: Windows has no reader of its own for a page. It is the one expo-camera uses in a browser, but brought by the app
 * itself, which asks no other server for it, and only once there is a code to read.
 */
const address = typeof wasm === 'string' ? wasm : wasm.uri;
// A code is large in its picture: more points than these only take longer.
const most = 1600;
let reader = null;

function openReader() {
  reader ??= import('zxing-wasm/reader').then(zxing => {
    zxing.prepareZXingModule({ overrides: { locateFile: () => address } });
    return zxing;
  });
  return reader;
}

/** The text of the QR code in a picture or in what a camera sees now, or null without one. @param {Blob | HTMLVideoElement} source */
export async function readCode(source) {
  const [{ readBarcodes }, picture] = await Promise.all([openReader(), createImageBitmap(source)]);
  const scale = Math.min(1, most / Math.max(picture.width, picture.height));
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));
  const pen = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true }));
  // One without a background is read on white.
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, width, height);
  pen.drawImage(picture, 0, 0, width, height);
  picture.close();
  const [found] = await readBarcodes(pen.getImageData(0, 0, width, height), { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 });
  return found?.text || null;
}
