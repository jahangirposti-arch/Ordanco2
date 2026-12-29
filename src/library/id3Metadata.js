const maxTagSize = 6 * 1024 * 1024;
const maxCoverSize = 3 * 1024 * 1024;
/** @typedef {{ version: number, flags: number, size: number }} Id3Header */
/** @typedef {{ data: Uint8Array, format: 'jpg' | 'png', type: number }} Id3Picture */
/** @typedef {{ title?: string, artist?: string, album?: string, cover?: Id3Picture }} Id3Metadata */

/** @type {Record<string, 'title' | 'artist' | 'album' | 'albumArtist'>} */
const fields = { TT2: 'title', TIT2: 'title', TP1: 'artist', TPE1: 'artist', TP2: 'albumArtist', TPE2: 'albumArtist', TAL: 'album', TALB: 'album' };

/** @param {Uint8Array} bytes @param {number} start @param {number} length */
function number(bytes, start, length, bits = 8) {
  let result = 0;
  for (let i = start; i < start + length; i++) {
    if (bytes[i] == null || (bits === 7 && bytes[i] > 127)) return 0;
    result = result * (2 ** bits) + bytes[i];
  }
  return result;
}

/** @param {Uint8Array} bytes the first ten of the file @returns {Id3Header | null} */
export function readId3Header(bytes) {
  if (bytes.length !== 10 || bytes[0] !== 73 || bytes[1] !== 68 || bytes[2] !== 51) return null;
  const version = bytes[3];
  const flags = bytes[5];
  const size = number(bytes, 6, 4, 7);
  if (![2, 3, 4].includes(version) || !size || size > maxTagSize || (version === 2 && (flags & 0x40))) return null;
  return { version, flags, size };
}

/** @param {Uint8Array} bytes */
function undoUnsync(bytes) {
  const result = new Uint8Array(bytes.length);
  let count = 0;
  for (let i = 0; i < bytes.length; i++) {
    result[count++] = bytes[i];
    if (bytes[i] === 255 && bytes[i + 1] === 0) i++;
  }
  return result.subarray(0, count);
}

/** @param {Uint8Array} value @param {number} encoding */
function decodeText(value, encoding) {
  if (encoding === 0) return String.fromCharCode(...value).split('\0')[0].trim();
  if (encoding === 3) return new TextDecoder().decode(value).split('\0')[0].trim();
  if (encoding !== 1 && encoding !== 2) return '';
  const littleEndian = encoding === 1 && value[0] === 255 && value[1] === 254;
  const bigEndianBom = encoding === 1 && value[0] === 254 && value[1] === 255;
  let decoded = '';
  for (let i = littleEndian || bigEndianBom ? 2 : 0; i + 1 < value.length; i += 2) {
    const unit = littleEndian ? value[i] + value[i + 1] * 256 : value[i] * 256 + value[i + 1];
    if (!unit) break;
    decoded += String.fromCharCode(unit);
  }
  return decoded.trim();
}

/** What kind of picture some bytes are, or null when it is not one the app shows. @param {Uint8Array} data @returns {'jpg' | 'png' | null} */
export function pictureFormat(data) {
  if (data.length < 8) return null;
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return 'jpg';
  return number(data, 0, 4) === 0x89504e47 && number(data, 4, 4) === 0x0d0a1a0a ? 'png' : null;
}

/** @param {Uint8Array} bytes @param {number} version @returns {Id3Picture | null} */
function picture(bytes, version) {
  const typeAt = version === 2 ? 4 : bytes.indexOf(0, 1) + 1;
  if (typeAt < 2) return null;
  const type = bytes[typeAt];
  if (type !== 0 && type !== 3) return null;
  const encoding = bytes[0];
  const width = encoding === 1 || encoding === 2 ? 2 : 1;
  for (let i = typeAt + 1; i + width < bytes.length; i += width) {
    if (bytes[i] !== 0 || (width === 2 && bytes[i + 1] !== 0)) continue;
    const data = bytes.subarray(i + width);
    const format = data.length <= maxCoverSize ? pictureFormat(data) : null;
    return format ? { data, format, type } : null;
  }
  return null;
}

/** @param {Uint8Array} raw what comes after the header @param {Id3Header} header @returns {Id3Metadata} */
export function readId3Metadata(raw, { version, flags, size }) {
  if (raw.length !== size) return {};
  const bytes = version < 4 && (flags & 0x80) ? undoUnsync(raw) : raw;
  const idSize = version === 2 ? 3 : 4;
  const frameHeaderSize = version === 2 ? 6 : 10;
  const extendedSize = version > 2 && (flags & 0x40) ? number(bytes, 0, 4, version === 4 ? 7 : 8) : 0;
  const start = flags & 0x40 ? extendedSize + (version === 3 ? 4 : 0) : 0;
  /** @type {Partial<Record<'title' | 'artist' | 'album' | 'albumArtist', string>>} */
  const metadata = {};
  /** @type {Id3Picture | undefined} */
  let cover;
  for (let offset = start; offset + frameHeaderSize <= bytes.length;) {
    const key = String.fromCharCode(...bytes.subarray(offset, offset + idSize));
    if (!/^[A-Z0-9]+$/.test(key)) break;
    const length = number(bytes, offset + idSize, idSize, version === 4 ? 7 : 8);
    const frameFlags = version === 2 ? 0 : bytes[offset + 9];
    const from = offset + frameHeaderSize;
    offset = from + length;
    if (offset > bytes.length) break;
    if (!length || (version === 3 && (frameFlags & 0xe0)) || (version === 4 && (frameFlags & 0x4c))) continue;
    let frame = bytes.subarray(from, offset);
    if (version === 4 && ((flags & 0x80) || (frameFlags & 0x02))) frame = undoUnsync(frame);
    if (version === 4 && (frameFlags & 0x01)) frame = frame.subarray(4);
    const field = fields[key];
    if (field && !metadata[field]) {
      const value = decodeText(frame.subarray(1, 769), frame[0]);
      if (value) metadata[field] = value.slice(0, 240);
    } else if ((key === 'PIC' || key === 'APIC') && cover?.type !== 3) {
      cover = picture(frame, version) ?? cover;
    }
  }
  // A song that does not say whose it is may say whose its album is.
  const { albumArtist, ...own } = metadata;
  return { ...own, ...(!own.artist && albumArtist ? { artist: albumArtist } : {}), cover };
}
