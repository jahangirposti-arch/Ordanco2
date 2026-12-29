/**
 * The drawings of a playlist cover, as plain numbers: where each piece goes and how big it is, on a square of side 1 or as a
 * share of its place. The same `variant` always gives the same drawing, whatever size it is drawn at.
 */
import { artistFaces } from '../theme/artistFaces.js';
import { textWidth } from '../theme/artistLetters.js';
import { coverFonts } from './coverDesign.js';

/** Numbers from 0 to 1 that look drawn by lot and are always the same for a `seed`. */
export function rolls(seed) {
  let state = (seed + 1) * 0x9E3779B9 >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));

/** The colour `share` of the way from one #RRGGBB to another. */
export function blend(from, to, share) {
  const end = channels(to);
  return '#' + channels(from).map((value, at) => Math.round(value + (end[at] - value) * share).toString(16).padStart(2, '0')).join('');
}

/** The heights of the bars of a sound, from 0 to 1: two waves that meet, quiet at both ends. */
export function waveBars(variant, count) {
  const roll = rolls(variant);
  const [first, second, phase, turn] = [1.2 + roll() * 1.8, 3 + roll() * 3, roll() * Math.PI * 2, roll() * Math.PI * 2];
  return Array.from({ length: count }, (_, at) => {
    const along = (at + .5) / count;
    const swell = .55 + .28 * Math.sin(along * first * Math.PI * 2 + phase) + .17 * Math.sin(along * second * Math.PI * 2 + turn);
    return Math.max(.1, Math.min(1, swell * (.4 + .6 * Math.sin(along * Math.PI)) * (.82 + roll() * .36)));
  });
}

/** How big each dot of a screen print is, from 0 to 1, in rows: a wave of ink that crosses it. */
export function dotRows(variant, columns, rows) {
  const roll = rolls(variant);
  const angle = roll() * Math.PI * 2;
  const reach = .75 + roll() * .7;
  const phase = roll() * Math.PI * 2;
  return Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => {
    const across = (column / (columns - 1) - .5) * Math.cos(angle) + (row / (rows - 1) - .5) * Math.sin(angle);
    return .16 + .84 * (.5 + .5 * Math.sin(across * reach * Math.PI * 2 + phase));
  }));
}

/** The pieces that a tile can hold. A `turn` is a quarter of the way round. */
export const tileShapes = Object.freeze(['quarter', 'half', 'circle', 'leaf', 'ring', 'plain']);

/** Tiles of a poster made of plain shapes: what each holds, how it is turned, and which of four tones it and its ground have. */
export function shapeTiles(variant, count) {
  const roll = rolls(variant);
  const pick = size => Math.floor(roll() * size);
  let last = '';
  let ground = pick(4);
  return Array.from({ length: count }, () => {
    let shape = tileShapes[pick(tileShapes.length)];
    // Two alike in a row read as a mistake.
    if (shape === last) shape = tileShapes[(tileShapes.indexOf(shape) + 1 + pick(tileShapes.length - 2)) % tileShapes.length];
    last = shape;
    ground = (ground + 1 + pick(3)) % 4;
    return { shape, turn: pick(4), ground, tone: (ground + 1 + pick(3)) % 4 };
  });
}

/**
 * Three lights on a wall, the great one first: where each is, how far it reaches (all on a square of side 1) and which of
 * three tones it has. They stand apart from each other, in the part that the words leave free.
 */
export function auraLights(variant) {
  const roll = rolls(variant);
  const first = roll();
  const turn = Math.floor(roll() * 3);
  return [
    { x: first, y: roll() * .3, reach: .6 + roll() * .3, tone: turn },
    { x: (first + .4 + roll() * .3) % 1, y: roll() * .45, reach: .34 + roll() * .28, tone: (turn + 1) % 3 },
    { x: (first + .7 + roll() * .2) % 1, y: .3 + roll() * .3, reach: .3 + roll() * .26, tone: (turn + 2) % 3 },
  ];
}

/** The size at which a title fits in `lines` lines of `width` without cutting a word, up to `most`. */
export function titleSize(text, font, width, lines, most) {
  // Of the faces that come in a file it is known how wide each letter is.
  const face = Object.hasOwn(artistFaces, font) ? artistFaces[font] : null;
  const letter = coverFonts.find(({ id }) => id === font)?.letter ?? .6;
  const wide = part => (face ? textWidth(face, part) : part.length * letter);
  const longest = Math.max(letter, ...text.split(/\s+/).map(wide));
  // One that filled its place to the last point would be cut by the half that a system rounds. And a line is seldom full where there are more.
  const line = width * .975;
  const room = lines > 1 ? width * lines * .82 : line;
  return Math.min(most, line / longest, room / Math.max(letter, wide(text)));
}

/** The words of a title in up to four lines as even as they can be, each as short as its longest word allows. */
export function posterLines(title) {
  const words = String(title ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  for (let width = Math.max(...words.map(word => word.length)); ; width++) {
    const lines = [words[0]];
    for (const word of words.slice(1)) {
      const joined = lines[lines.length - 1] + ' ' + word;
      if (joined.length <= width) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    if (lines.length <= 4) return lines;
  }
}
