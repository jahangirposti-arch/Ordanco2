/**
 * The figures of src/theme/artistFaces.js, read from the type faces themselves (assets/fonts/artists): how wide each letter is, how far
 * they all go and which ones there are. After adding or changing a face: node scripts/face-widths.mjs, and copy what it prints.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { east, west } from '../src/theme/artistFaces.js';

const folder = fileURLToPath(new URL('../assets/fonts/artists/', import.meta.url));
// The letters whose width is written down, from the space to the tilde, and the unit: a 64th of the size, one character each.
const first = 32;
const last = 126;
const unit = 64;
const ascii = String.fromCharCode(...Array.from({ length: last - first + 1 }, (_, index) => first + index));

/** The glyph of each character, from the tables a phone reads. */
function glyphs(bytes, at) {
  const map = new Map();
  for (let index = 0; index < bytes.readUInt16BE(at + 2); index++) {
    const platform = bytes.readUInt16BE(at + 4 + index * 8);
    const encoding = bytes.readUInt16BE(at + 6 + index * 8);
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const table = at + bytes.readUInt32BE(at + 8 + index * 8);
    if (bytes.readUInt16BE(table) !== 4) continue;
    const segments = bytes.readUInt16BE(table + 6) / 2;
    for (let segment = 0; segment < segments; segment++) {
      const end = bytes.readUInt16BE(table + 14 + segment * 2);
      const start = bytes.readUInt16BE(table + 16 + segments * 2 + segment * 2);
      const delta = bytes.readUInt16BE(table + 16 + segments * 4 + segment * 2);
      for (let code = start; code <= end && code < 0xffff; code++) map.set(code, (code + delta) & 0xffff);
    }
  }
  return map;
}

/** What the app has to know of a type face. */
export function measure(bytes) {
  const tables = {};
  for (let index = 0; index < bytes.readUInt16BE(4); index++) {
    const at = 12 + index * 16;
    tables[bytes.toString('latin1', at, at + 4)] = bytes.readUInt32BE(at + 8);
  }
  const em = bytes.readUInt16BE(tables.head + 18);
  const metrics = bytes.readUInt16BE(tables.hhea + 34);
  const map = glyphs(bytes, tables.cmap);
  const advance = glyph => bytes.readUInt16BE(tables.hmtx + 4 * Math.min(glyph, metrics - 1)) / em;
  // Left, down, right and up of what is drawn, or nothing for a letter without any.
  const box = char => {
    const glyph = map.get(char.codePointAt(0));
    if (glyph === undefined) return null;
    const [at, end] = [0, 4].map(by => bytes.readUInt32BE(tables.loca + glyph * 4 + by));
    return at === end ? null : { advance: advance(glyph), sides: [2, 4, 6, 8].map(by => bytes.readInt16BE(tables.glyf + at + by) / em) };
  };
  const reach = (text, far) => Math.max(0, ...[...text].map(box).filter(Boolean).map(far));
  let widths = '';
  for (const char of ascii) {
    // From "0" on, without the two characters that would have to be escaped in a string.
    const value = 48 + Math.min(76, Math.round(advance(map.get(char.charCodeAt(0)) ?? map.get(120)) * unit / 2));
    widths += String.fromCharCode(value >= 92 ? value + 1 : value);
  }
  const letters = [...ascii].filter(char => /[A-Za-z0-9]/.test(char)).join('');
  const round = value => Math.round(value * 100) / 100;
  return {
    widths, ascent: round(bytes.readInt16BE(tables.hhea + 4) / em), descent: round(-bytes.readInt16BE(tables.hhea + 6) / em),
    up: round(reach('ABCDEFGHIJKLMNOPQRSTUVWXYZbdfhkl', ({ sides }) => sides[3])), accents: round(reach('ÁÉÍÓÚÑÖ', ({ sides }) => sides[3])),
    down: round(reach('gjpqyQJ', ({ sides }) => -sides[1])), side: round(reach(letters, ({ advance: wide, sides }) => Math.max(-sides[0], sides[2] - wide))),
    lacks: [...ascii.slice(1) + west + east].filter(char => !map.has(char.codePointAt(0))).join(''),
  };
}

export const measured = () => Object.fromEntries(readdirSync(folder).filter(name => name.endsWith('.ttf')).sort()
  .map(name => [name.slice(0, -4), measure(readFileSync(folder + name))]));

/** @param {string} text */
const quoted = text => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

/** The letters a face lacks, as they are written in the table. @param {string} lacks */
export function missing(lacks) {
  const all = lacks.endsWith(west + east) ? [west + east, 'west + east'] : lacks.endsWith(east) ? [east, 'east'] : ['', ''];
  const own = lacks.slice(0, lacks.length - all[0].length);
  return [own && quoted(own), all[1]].filter(Boolean).join(' + ') || "''";
}

/** A face as a line of the table. */
export const lineOf = (name, { widths, lacks, ...rest }, cuts) => `  ${name}: { widths: ${quoted(widths)}, ${Object.entries(rest).map(([key, value]) => `${key}: ${value}`).join(', ')}, lacks: ${missing(lacks)}, cuts: [${cuts.map(quoted).join(', ')}] },`;

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [name, figures] of Object.entries(measured())) console.log(lineOf(name, figures, []));
