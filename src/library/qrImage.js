import createQrCode from 'qrcode-generator';

const margin = 4;
const scale = 8;

/** The modules of the QR code of an ASCII text: how many to a side, and which are dark. */
export function qrModules(text) {
  const code = createQrCode(0, 'L');
  code.addData(text, 'Byte');
  code.make();
  return { size: code.getModuleCount(), isDark: (row, column) => code.isDark(row, column) };
}

/** A picture of two colours as a BMP, the one format that needs no compressor. Rows go from the bottom up. */
function bitmap(side, isDark) {
  const rowBytes = Math.ceil(side / 32) * 4;
  const head = 62;
  const bytes = new Uint8Array(head + rowBytes * side);
  const view = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4d]);
  view.setUint32(2, bytes.length, true);
  view.setUint32(10, head, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, side, true);
  view.setInt32(22, side, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 1, true);
  view.setUint32(34, rowBytes * side, true);
  // The palette: white, then black.
  view.setUint32(54, 0x00ffffff, true);
  for (let y = 0; y < side; y++) {
    const row = head + (side - 1 - y) * rowBytes;
    for (let x = 0; x < side; x++) if (isDark(x, y)) bytes[row + (x >> 3)] |= 128 >> (x & 7);
  }
  return bytes;
}

/** The QR code of a text as an image: a data URI. */
export function qrImage(text) {
  const { size, isDark } = qrModules(text);
  const bytes = bitmap((size + margin * 2) * scale, (x, y) => {
    const column = Math.floor(x / scale) - margin;
    const row = Math.floor(y / scale) - margin;
    return column >= 0 && row >= 0 && column < size && row < size && isDark(row, column);
  });
  let binary = '';
  for (let index = 0; index < bytes.length; index += 4096) binary += String.fromCharCode(...bytes.subarray(index, index + 4096));
  return 'data:image/bmp;base64,' + btoa(binary);
}
