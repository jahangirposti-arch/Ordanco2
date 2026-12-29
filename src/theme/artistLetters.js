import { artistFaces, east, knownLetters, west } from './artistFaces.js';

/**
 * The lettering of an artist's name, or of the title of an album (albumLetters.js), like the one on a poster: a type face and a way of cutting it that are always the same for the
 * same name, on every device. Whoever is known for one has it chosen by hand (artistFaces.js) and for the others the name itself
 * decides. The size comes from how wide its letters really are, so that the name fills its line.
 */

/**
 * What each cut does. `tracking` is a share of the size, and `tilt` degrees. A `relief` stands on its own thickness, an `echo` leaves
 * two more names behind it, a `ramp` goes from one colour to another letter by letter, a `duo` has its last word in colour, a `tint` all
 * of it, a `drop` is printed twice out of register and a `glow` is a neon.
 * @type {Record<string, { upper?: boolean, lower?: boolean, tracking?: number, tilt?: number, relief?: boolean, echo?: boolean, ramp?: boolean, duo?: boolean, tint?: boolean, drop?: boolean, glow?: boolean }>}
 */
const cuts = {
  plain: {},
  upper: { upper: true, relief: true },
  lower: { lower: true, tint: true },
  wide: { upper: true, tracking: .09, ramp: true },
  tilt: { tilt: -3, drop: true },
  relief: { relief: true },
  echo: { echo: true },
  ramp: { ramp: true },
  duo: { duo: true },
  tint: { tint: true },
  drop: { drop: true },
  glow: { glow: true },
};

const ids = Object.keys(artistFaces);
// The faces whose every letter drips under its line, and not only those with a tail.
const dripping = new Set(['Nosifer', 'RubikWetPaint']);
/** @type {Map<string, string>} */
const known = new Map(Object.entries(knownLetters).flatMap(([letters, names]) => names.map(name => /** @type {[string, string]} */ ([name, letters]))));

/** @param {string} name */
export const keyOf = name => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** A number that is always the same for a name. @param {string} text */
export function hash(text) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ (char.codePointAt(0) ?? 0), 16777619);
  value = Math.imul(value ^ (value >>> 16), 2246822507);
  return (value ^ (value >>> 13)) >>> 0;
}

// Letters that no accent explains, by the one they are as wide as.
/** @type {Record<string, string>} */
const like = { 'ß': 'B', 'æ': 'm', 'Æ': 'M', 'ø': 'o', 'Ø': 'O', 'đ': 'd', 'Đ': 'D', 'ð': 'd', 'Ð': 'D', 'þ': 'p', 'Þ': 'P', 'ł': 'l', 'Ł': 'L', 'ı': 'i', 'œ': 'm', 'Œ': 'M', '’': "'", '‘': "'", '–': '-', '´': "'" };

/** How wide a text is in a face, as a share of its size. @param {import('./artistFaces.js').ArtistFace} face @param {string} text @param {number} [tracking] */
export function textWidth(face, text, tracking = 0) {
  let total = 0;
  for (const char of text) {
    const plain = like[char] ?? char.normalize('NFD')[0];
    const code = face.widths.charCodeAt(plain.charCodeAt(0) - 32) || 65;
    total += ((code > 92 ? code - 1 : code) - 48) / 32 + tracking;
  }
  return total;
}

// The letters names are written with here. The rest (hangul, kana, Cyrillic…) is for the face of the phone.
const written = new Set([...Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)), ...west, ...east]);

/** Whether a face has every letter of a name. @param {import('./artistFaces.js').ArtistFace} face @param {string} text */
const writes = (face, text) => !face.lacks || ![...text].some(char => face.lacks.includes(char));

/** The words in `count` lines, as even as they can be. @param {string[]} words @param {number} count @param {(line: string) => number} measure */
function split(words, count, measure) {
  /** @type {{ lines: string[], widest: number } | null} */
  let best = null;
  /** @param {number} from @param {number} left @param {string[]} lines */
  const go = (from, left, lines) => {
    if (left === 1) {
      const all = [...lines, words.slice(from).join(' ')];
      const widest = Math.max(...all.map(measure));
      if (!best || widest < best.widest) best = { lines: all, widest };
      return;
    }
    for (let to = from + 1; to <= words.length - left + 1; to++) go(to, left - 1, [...lines, words.slice(from, to).join(' ')]);
  };
  go(0, count, []);
  return /** @type {{ lines: string[], widest: number }} */ (/** @type {unknown} */ (best));
}

// How tall the letters may be with one line, two and three, as a share of the tallest; and how much a second line has to give in size to be worth it.
const share = [1, .8, .62];
const worth = .86;

/** The lines a name goes in and the size of its letters. @param {string} id @param {string} cutId @param {string} name @param {number} width @param {number} tallest */
function fit(id, cutId, name, width, tallest) {
  const face = artistFaces[id];
  const cut = cuts[cutId] ?? cuts.plain;
  const shown = cut.upper ? name.toLocaleUpperCase('es') : cut.lower ? name.toLocaleLowerCase('es') : name;
  const words = shown.split(/\s+/);
  let best = null;
  for (let count = 1; count <= Math.min(3, words.length); count++) {
    const { lines, widest } = split(words, count, line => textWidth(face, line, cut.tracking));
    const size = Math.min(width * .97 / widest, tallest * share[count - 1] / face.up);
    const value = size * worth ** (count - 1);
    if (!best || value > best.value) best = { lines, size, value };
  }
  return { face, cut, shown, ...best, lines: best?.lines ?? [shown], size: best?.size ?? tallest };
}

// The face is chosen for a narrow phone, so that it is the same one on every screen: one that leaves its letters at least this tall there. No
// face does so with the longest ones, and they do with less.
const reference = { width: 330, tallest: 60, least: [25, 20] };

/** Which face and which cut a name has, or null when no face can write it. @param {string | undefined} name */
export function lettersOf(name) {
  const text = (name ?? '').replace(/\s+/g, ' ').trim();
  if (!text || [...text].some(char => !written.has(char))) return null;
  const key = keyOf(text);
  const seed = hash(key || text);
  const [face, cut] = known.get(key)?.split('.') ?? [];
  if (face && writes(artistFaces[face], text)) return { face, cut };
  const able = ids.filter(id => writes(artistFaces[id], text));
  return looksOf(text, able.map((_, step) => {
    const id = able[(seed + step * 11) % able.length];
    const { cuts: own } = artistFaces[id];
    return { face: id, cut: own[(seed >>> 9) % own.length] };
  }));
}

/**
 * The first of some letters, the ones that suit it best first, that can write a name and leave it as tall as it should be, or null.
 * @param {string} name @param {{ face: string, cut: string }[]} candidates
 */
export function looksOf(name, candidates) {
  const text = name.replace(/\s+/g, ' ').trim();
  if (!text || [...text].some(char => !written.has(char))) return null;
  const tried = [];
  for (const chosen of candidates) {
    if (!writes(artistFaces[chosen.face], text)) continue;
    const tall = fit(chosen.face, chosen.cut, text, reference.width, reference.tallest).size * artistFaces[chosen.face].up;
    if (tall >= reference.least[0]) return chosen;
    tried.push({ chosen, tall });
  }
  const tallest = Math.max(...tried.map(({ tall }) => tall));
  return tried.find(({ tall }) => tall >= Math.min(reference.least[1], tallest))?.chosen ?? null;
}

/**
 * How a name is drawn in that width: its lines, the style of its letters and the space round them, so that none is cut and what comes
 * after is as far from them as from any other text. `tallest` is how tall a capital may be. `behind` are the copies of the name under it, from
 * the farthest to the nearest: how far each one is, and which of the colours of the name it has.
 * @param {string} name @param {{ face: string, cut: string }} letters @param {{ width: number, tallest: number }} room
 */
export function lettering(name, letters, { width, tallest }) {
  const { face, cut, shown, lines, size } = fit(letters.face, letters.cut, name.replace(/\s+/g, ' ').trim(), Math.max(80, width), tallest);
  const up = /[À-ÖØ-ÝĆČĎĘĚĞİŃŇŐŘŚŞŠŤŮŰŹŻŽ]/u.test(shown) || (face.down < .1 && /[à-öø-ý]/u.test(shown)) ? Math.max(face.up, face.accents) : face.up;
  const down = dripping.has(letters.face) || /[gjpqyçþ,;QJ]/.test(shown) ? face.down : Math.min(face.down, .06);
  const line = Math.round(size * (up + down + (lines.length > 1 ? .1 : .06)));
  // Every system puts the line a face asks for in the middle of the one it is given.
  const baseline = (line - (face.ascent + face.descent) * size) / 2 + face.ascent * size;
  const over = Math.max(0, Math.ceil(up * size - baseline + size * .04));
  const under = Math.max(0, Math.ceil(down * size - (line - baseline) + size * .04));
  const lean = cut.tilt ? Math.sin(Math.abs(cut.tilt) * Math.PI / 180) * Math.min(width, Math.max(...lines.map(text => textWidth(face, text, cut.tracking))) * size) / 2 : 0;
  const behind = cut.relief ? thickness(size) : cut.echo ? echoes(size) : [];
  const light = cut.glow ? Math.round(size * .34) : cut.drop ? Math.max(2, Math.round(size * .055)) : 0;
  return {
    family: 'Artist' + letters.face, lines, size: Math.round(size * 10) / 10, tall: size * face.up, lineHeight: line, letterSpacing: Math.round((cut.tracking ?? 0) * size * 10) / 10,
    over, under, foot: Math.round(under + line - baseline - down * size), lean: Math.round(lean), behind, light,
    // A system draws nothing of a text out of its own box: what gets out of the letters needs room there.
    room: Math.ceil(face.side * size) + Math.max(8, light, ...behind.map(({ x }) => x)), fall: Math.max(0, ...behind.map(({ y }) => y)),
    tilt: cut.tilt ?? 0, ramp: Boolean(cut.ramp), duo: Boolean(cut.duo), tint: Boolean(cut.tint), drop: Boolean(cut.drop), glow: Boolean(cut.glow),
  };
}

/** The thickness of a name in relief: copies of it a step apart, close enough to be seen as one side. @param {number} size @returns {Behind[]} */
function thickness(size) {
  const deep = Math.min(8, Math.max(3, size * .085));
  const steps = Math.ceil(deep / 1.4);
  return Array.from({ length: steps }, (_, index) => {
    const far = Math.round(deep * (steps - index) / steps * 10) / 10;
    return { x: far, y: far, color: 'bright' };
  });
}

/** The names a name leaves behind, one of each colour. @param {number} size @returns {Behind[]} */
function echoes(size) {
  const step = Math.round(Math.min(6, Math.max(2.5, size * .07)) * 10) / 10;
  return /** @type {const} */ (['deep', 'second', 'bright']).map((color, index) => ({ x: (3 - index) * step, y: (3 - index) * step, color }));
}

/** @typedef {{ x: number, y: number, color: 'bright' | 'second' | 'deep' }} Behind */

/** The letters of a name with how far along it each one is, from 0 to 1: every line goes the whole way. @param {string[]} lines @returns {{ text: string, along: number }[]} */
export function alongName(lines) {
  return lines.flatMap((line, index) => {
    const letters = [...line];
    return letters.map((text, at) => ({ text: at === letters.length - 1 && index < lines.length - 1 ? text + '\n' : text, along: letters.length > 1 ? at / (letters.length - 1) : 0 }));
  });
}

/** A name in two colours: its last line, its last word or, when it is only one, its first letter. @param {string[]} lines @returns {{ text: string, second: boolean }[]} */
export function twoParts(lines) {
  if (lines.length > 1) return [{ text: lines.slice(0, -1).join('\n') + '\n', second: false }, { text: lines[lines.length - 1], second: true }];
  const [line] = lines;
  const at = line.lastIndexOf(' ');
  if (at > 0) return [{ text: line.slice(0, at + 1), second: false }, { text: line.slice(at + 1), second: true }];
  const [lead] = line;
  return [{ text: lead, second: true }, { text: line.slice(lead.length), second: false }];
}
