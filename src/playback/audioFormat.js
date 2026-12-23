/**
 * Identify lossless formats by their file headers. An extension alone is insufficient.
 * @param {Uint8Array} bytes
 */
export function losslessAudioFormat(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const is = (/** @type {number} */ offset, /** @type {string} */ value) => [...value].every((letter, index) => bytes[offset + index] === letter.charCodeAt(0));
  if (bytes.length >= 42 && is(0, 'fLaC') && (bytes[4] & 127) === 0 && view.getUint32(4) % 0x1000000 === 34) return 'FLAC';
  if (!is(0, 'RIFF') || !is(8, 'WAVE')) return null;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset + 4, true);
    if (is(offset, 'fmt ') && size >= 16 && offset + 24 <= bytes.length) {
      const codec = view.getUint16(offset + 8, true);
      const channels = view.getUint16(offset + 10, true);
      const bits = view.getUint16(offset + 22, true);
      if (!channels || !view.getUint32(offset + 12, true)) return null;
      if ((codec === 1 && [8, 16, 24, 32].includes(bits)) || (codec === 3 && [32, 64].includes(bits))) return 'WAV';
      // WAVE_FORMAT_EXTENSIBLE uses a GUID to identify the actual encoding.
      if (codec === 0xfffe && size >= 40 && offset + 48 <= bytes.length && view.getUint32(offset + 32, true) === 1
        && view.getUint32(offset + 36, true) === 0x00100000 && view.getUint32(offset + 40) === 0x800000aa
        && view.getUint32(offset + 44) === 0x00389b71 && [8, 16, 24, 32].includes(bits)) return 'WAV';
      return null;
    }
    offset += 8 + size + (size % 2);
  }
  return null;
}
