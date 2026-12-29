import { pictureFormat, readId3Header, readId3Metadata } from './id3Metadata.js';

/**
 * What a music file says of itself: its title, its artist, its album, its cover and how long it is. Each kind of file keeps it in
 * its own way, and only the parts that say it are read, wherever they are: a song may weigh hundreds of megabytes.
 *
 * Nothing here trusts what it reads. A size that goes past the end of the file, a list that never ends or a text that is not one
 * leave that part out, and the song plays all the same.
 *
 * @typedef {{ title?: string, artist?: string, album?: string, duration?: number, cover?: { data: Uint8Array, format: 'jpg' | 'png' } }} AudioTags
 * @typedef {{ size: number, read: (offset: number, length: number) => Promise<Uint8Array> }} AudioFile
 */

const mostCover = 3 * 1024 * 1024;
const mostText = 64 * 1024;
const mostParts = 512;
// Nobody has a song of more than a week: a length like that is a damaged file.
const longest = 7 * 24 * 3600;

const utf8 = new TextDecoder();
/** @param {Uint8Array} bytes @param {number} at @param {number} length */
const ascii = (bytes, at, length) => String.fromCharCode(...bytes.subarray(at, at + length));
/** @param {Uint8Array} bytes @param {number} at @param {number} length */
function big(bytes, at, length) {
  let value = 0;
  for (let index = at; index < at + length; index++) value = value * 256 + (bytes[index] ?? 0);
  return value;
}
/** @param {Uint8Array} bytes @param {number} at @param {number} length */
function little(bytes, at, length) {
  let value = 0;
  for (let index = at + length - 1; index >= at; index--) value = value * 256 + (bytes[index] ?? 0);
  return value;
}
/** @param {string} value */
const text = value => value.replace(/\0[\s\S]*$/, '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 240);
/** @param {number} seconds */
const lasting = seconds => (seconds > 0 && seconds < longest ? Math.round(seconds * 1000) / 1000 || undefined : undefined);

/** @param {AudioTags} tags @param {'title' | 'artist' | 'album'} field @param {string} value the first one that is said stays */
function say(tags, field, value) {
  const said = text(value);
  if (said && !tags[field]) tags[field] = said;
}

/** @param {AudioTags} tags @param {Uint8Array} data */
function show(tags, data) {
  const format = data.length <= mostCover ? pictureFormat(data) : null;
  if (format) tags.cover = { data, format };
}

/** The tag that goes before the sound in MP3 and AAC, and sometimes in others. @param {AudioFile} file @param {number} at */
async function id3(file, at) {
  const header = readId3Header(await file.read(at, 10));
  if (!header) return { tags: /** @type {AudioTags} */ ({}), end: at };
  const { cover, ...tags } = readId3Metadata(await file.read(at + 10, header.size), header);
  return { tags: /** @type {AudioTags} */ ({ ...tags, ...(cover ? { cover: { data: cover.data, format: cover.format } } : {}) }), end: at + 10 + header.size };
}

/** FLAC: blocks, each with its kind and its size. @param {AudioFile} file @param {number} from */
async function flac(file, from) {
  /** @type {AudioTags} */
  const tags = {};
  let albumArtist = '';
  let front = false;
  let at = from + 4;
  for (let part = 0; part < mostParts && at + 4 <= file.size; part++) {
    const head = await file.read(at, 4);
    if (head.length < 4) break;
    const [kind, last, size] = [head[0] & 127, Boolean(head[0] & 128), big(head, 1, 3)];
    at += 4;
    if (at + size > file.size) break;
    if (kind === 0 && size >= 18) {
      const info = await file.read(at, 18);
      const rate = big(info, 10, 3) >> 4;
      tags.duration = lasting(((info[13] & 15) * 2 ** 32 + big(info, 14, 4)) / rate);
    } else if (kind === 4) {
      const bytes = await file.read(at, Math.min(size, mostText));
      let place = 4 + little(bytes, 0, 4);
      const count = Math.min(little(bytes, place, 4), mostParts);
      place += 4;
      for (let index = 0; index < count && place + 4 <= bytes.length; index++) {
        const length = little(bytes, place, 4);
        place += 4;
        if (place + length > bytes.length) break;
        const comment = utf8.decode(bytes.subarray(place, place + length));
        place += length;
        const split = comment.indexOf('=');
        const name = comment.slice(0, split).toUpperCase();
        if (name === 'TITLE' || name === 'ARTIST' || name === 'ALBUM') say(tags, /** @type {any} */ (name.toLowerCase()), comment.slice(split + 1));
        else if (/^ALBUM ?ARTIST$/.test(name)) albumArtist ||= comment.slice(split + 1);
      }
    } else if (kind === 6 && size > 32 && size <= mostCover + mostText && !front) {
      const bytes = await file.read(at, size);
      const type = big(bytes, 0, 4);
      let place = 8 + big(bytes, 4, 4);
      place += 4 + big(bytes, place, 4) + 16;
      const length = big(bytes, place, 4);
      if ((type === 0 || type === 3) && place + 4 + length <= bytes.length) {
        show(tags, bytes.subarray(place + 4, place + 4 + length));
        front = type === 3 && Boolean(tags.cover);
      }
    }
    at += size;
    if (last) break;
  }
  // A song that does not say whose it is may say whose its album is.
  say(tags, 'artist', albumArtist);
  return tags;
}

const titleOf = /** @type {Record<string, 'title' | 'artist' | 'album'>} */ ({ '\u00a9nam': 'title', '\u00a9ART': 'artist', '\u00a9alb': 'album' });
// The boxes that have others inside, and what goes in each before them.
const nested = /** @type {Record<string, number>} */ ({ moov: 0, udta: 0, meta: 4, ilst: 0 });

/** M4A: boxes inside boxes. What it says of the song may be at the end, after the sound. @param {AudioFile} file */
async function mp4(file) {
  /** @type {AudioTags} */
  const tags = {};
  let left = mostParts;
  let albumArtist = '';
  /** @param {number} from @param {number} to @param {string} inside */
  async function boxes(from, to, inside) {
    for (let at = from; at + 8 <= to && left-- > 0;) {
      const head = await file.read(at, 16);
      if (head.length < 8) return;
      let [size, start] = [big(head, 0, 4), at + 8];
      const kind = ascii(head, 4, 4);
      if (size === 1) { size = big(head, 8, 8); start = at + 16; }
      else if (size === 0) size = to - at;
      const end = at + size;
      if (end < start || end > to) return;
      if (inside === 'ilst') await item(kind, start, end);
      else if (kind === 'mvhd') {
        const bytes = await file.read(start, 32);
        const [scale, length] = bytes[0] === 1 ? [big(bytes, 20, 4), big(bytes, 24, 8)] : [big(bytes, 12, 4), big(bytes, 16, 4)];
        tags.duration = lasting(length / scale);
      } else if (Object.hasOwn(nested, kind)) await boxes(start + nested[kind], end, kind);
      at = end;
    }
  }
  /** @param {string} kind @param {number} from @param {number} to */
  async function item(kind, from, to) {
    const wanted = titleOf[kind] || kind === 'aART' || (kind === 'covr' && !tags.cover);
    if (!wanted || to - from <= 16 || to - from > mostCover + mostText) return;
    const head = await file.read(from, 16);
    const size = big(head, 0, 4);
    if (ascii(head, 4, 4) !== 'data' || size <= 16 || from + size > to) return;
    if (kind === 'covr') { show(tags, await file.read(from + 16, size - 16)); return; }
    const said = utf8.decode(await file.read(from + 16, Math.min(size - 16, 1024)));
    if (kind === 'aART') albumArtist = said;
    else say(tags, titleOf[kind], said);
  }
  await boxes(0, file.size, '');
  say(tags, 'artist', albumArtist);
  return tags;
}

/** The text of a WAV, which is in UTF-8 or in that of old Windows. @param {Uint8Array} bytes */
function oldText(bytes) {
  const said = utf8.decode(bytes);
  return said.includes('\ufffd') ? String.fromCharCode(...bytes) : said;
}

/** WAV: pieces, each with its name and its size. @param {AudioFile} file */
async function wav(file) {
  /** @type {AudioTags} */
  let tags = {};
  let rate = 0;
  let duration;
  for (let at = 12, part = 0; part < mostParts && at + 8 <= file.size; part++) {
    const head = await file.read(at, 8);
    if (head.length < 8) break;
    const [name, size] = [ascii(head, 0, 4), little(head, 4, 4)];
    const start = at + 8;
    if (name === 'fmt ') rate = little(await file.read(start, 16), 8, 4);
    // One that was cut short, or written as it was recorded, says a size that it does not have.
    else if (name === 'data') duration = lasting(Math.min(size, file.size - start) / rate);
    else if (/^id3 $/i.test(name)) tags = { ...tags, ...(await id3(file, start)).tags };
    else if (name === 'LIST' && size > 4 && size <= mostText) {
      const bytes = await file.read(start, size);
      const fields = /** @type {Record<string, 'title' | 'artist' | 'album'>} */ ({ INAM: 'title', IART: 'artist', IPRD: 'album' });
      if (ascii(bytes, 0, 4) === 'INFO') {
        for (let place = 4; place + 8 <= bytes.length;) {
          const length = little(bytes, place + 4, 4);
          const field = fields[ascii(bytes, place, 4)];
          if (field) say(tags, field, oldText(bytes.subarray(place + 8, place + 8 + Math.min(length, 1024))));
          place += 8 + length + length % 2;
        }
      }
    }
    at = start + size + size % 2;
  }
  return { ...tags, duration };
}

const layer3 = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
const rates = [44100, 48000, 32000];

/** One frame of MP3, or null when that is not one. @param {Uint8Array} bytes @param {number} at */
function frameAt(bytes, at) {
  if (at + 4 > bytes.length || bytes[at] !== 255 || (bytes[at + 1] & 0xe6) !== 0xe2) return null;
  const version = bytes[at + 1] >> 3 & 3;
  const [bits, speed] = [bytes[at + 2] >> 4, bytes[at + 2] >> 2 & 3];
  if (version === 1 || !bits || bits === 15 || speed === 3) return null;
  const first = version === 3;
  const rate = rates[speed] / (first ? 1 : version === 2 ? 2 : 4);
  const bitrate = layer3[first ? 0 : 1][bits] * 1000;
  const samples = first ? 1152 : 576;
  const mono = bytes[at + 3] >> 6 === 3;
  return { rate, bitrate, samples, size: Math.floor(samples / 8 * bitrate / rate) + (bytes[at + 2] >> 1 & 1), side: first ? (mono ? 17 : 32) : mono ? 9 : 17 };
}

/** How long an MP3 is: what its first frame says, or what it weighs when all of them weigh the same. @param {AudioFile} file @param {number} from */
async function mp3Duration(file, from) {
  const bytes = await file.read(from, 16 * 1024);
  for (let at = 0; at < bytes.length - 4; at++) {
    const frame = frameAt(bytes, at);
    if (!frame) continue;
    const next = frameAt(bytes, at + frame.size);
    if (!next || next.rate !== frame.rate) continue;
    const told = at + 4 + frame.side;
    if (/^(?:Xing|Info)$/.test(ascii(bytes, told, 4)) && bytes[told + 7] & 1) return lasting(big(bytes, told + 8, 4) * frame.samples / frame.rate);
    if (ascii(bytes, at + 36, 4) === 'VBRI') return lasting(big(bytes, at + 50, 4) * frame.samples / frame.rate);
    let place = at;
    for (let count = 0; count < 8; count++) {
      const other = frameAt(bytes, place);
      if (!other) break;
      if (other.bitrate !== frame.bitrate) return undefined;
      place += other.size;
    }
    return lasting((file.size - from - at) * 8 / frame.bitrate);
  }
  return undefined;
}

/** What a music file says of itself. One that is not what its name says has nothing to say. @param {AudioFile} file @returns {Promise<AudioTags>} */
export async function readAudioTags(file) {
  const { tags, end } = await id3(file, 0);
  const head = await file.read(end, 12);
  const kind = ascii(head, 0, 4);
  if (kind === 'fLaC') return { ...tags, ...await flac(file, end) };
  if (kind === 'RIFF' && ascii(head, 8, 4) === 'WAVE') return wav(file);
  if (ascii(head, 4, 4) === 'ftyp') return mp4(file);
  const duration = await mp3Duration(file, end);
  return duration ? { ...tags, duration } : tags;
}
