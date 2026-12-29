/**
 * The bubbles of the welcome: artists that float, of which the listener picks those they like. A picked one grows and brings others like it,
 * and what was not picked makes room. Here is what decides who is there and how they move; the drawing is in components/ArtistBubbles.js.
 */

import { nameKey } from './listeningStats.js';

/** @typedef {{ id: number, name: string, artworkUrl?: string }} TasteArtist */
/** @typedef {TasteArtist & { picked: boolean, near: number | null }} Bubble `near` is whom it came with */
/** @typedef {{ stage: Bubble[], pool: TasteArtist[], seen: number[] }} Stage */

/** Known everywhere and very different from each other, so that there is someone for everyone beside what is listened to in the country. */
const classics = /** @type {[number, string][]} */ ([
  [412, 'Queen'], [180, 'ABBA'], [119, 'Metallica'], [719, 'Bob Marley & The Wailers'], [27, 'Daft Punk'], [7768, 'Camarón de la Isla'], [357, 'Mecano'],
  [617, 'Frank Sinatra'], [4331, 'Ludovico Einaudi'], [10803980, 'BLACKPINK'], [525046, 'Kendrick Lamar'], [5024, 'Celia Cruz'], [293585, 'Avicii'], [415, 'Nirvana'],
  [75798, 'Adele'], [1910, 'Miles Davis'], [94024, 'Héctor Lavoe'], [4940, 'Joaquín Sabina'], [384236, 'Ed Sheeran'], [564, 'Rihanna'], [92, 'Linkin Park'],
  [1182, 'Arctic Monkeys'], [1935, 'Hans Zimmer'], [9635624, 'Billie Eilish'],
]).map(([id, name]) => ({ id, name, artworkUrl: `https://api.deezer.com/artist/${id}/image?size=big` }));

/** How many there are at once, how many come with one that is picked, and the least that is offered beside those picked. */
export const stageSize = 16;
const company = 4;
const offered = 8;

// What a chart of artists has that is not one.
const nobody = /h(?:ö|oe?)r(?:buch|b[üu]cher|spiel)|theft auto|disney|karaoke|blocksberg|soundtrack|audiolib|various|varios artistas/i;

/** @template T @param {T[]} list @param {() => number} random @returns {T[]} */
const shuffled = (list, random) => list.map(value => ({ value, at: random() })).sort((a, b) => a.at - b.at).map(({ value }) => value);

/** @param {TasteArtist} artist @param {number | null} [near] @param {boolean} [picked] @returns {Bubble} */
const bubble = ({ id, name, artworkUrl }, near = null, picked = false) => ({ id, name, artworkUrl, near, picked });

/**
 * Who is there at first: half of those most listened to and half of the classics, in a different order each time, with the rest waiting. Those
 * the listener already `follows`, by their names, are not asked about again.
 * @param {TasteArtist[]} popular @param {string[]} [follows] @param {() => number} [random] @returns {Stage}
 */
export function openingStage(popular, follows = [], random = Math.random) {
  const followed = new Set(follows.map(nameKey));
  const chart = popular.filter(artist => !nobody.test(artist.name) && !followed.has(nameKey(artist.name)));
  const taken = new Set(chart.map(artist => artist.id));
  // The first ones of the chart are nearly always there; after them, any.
  const known = [...shuffled(chart.slice(0, 12), random), ...shuffled(chart.slice(12), random)];
  const others = shuffled(classics.filter(artist => !taken.has(artist.id) && !followed.has(nameKey(artist.name))), random);
  const all = [];
  for (let at = 0; at < Math.max(known.length, others.length); at++) for (const list of [known, others]) if (list[at]) all.push(list[at]);
  return { stage: all.slice(0, stageSize).map(artist => bubble(artist)), pool: all.slice(stageSize), seen: all.slice(0, stageSize).map(artist => artist.id) };
}

/**
 * Artists who come in, in the place of those who have been there longest without being picked. @param {Stage} state @param {TasteArtist[]} artists @param {number | null} near
 * @returns {Stage}
 */
function enter(state, artists, near) {
  if (!artists.length) return state;
  const picked = state.stage.filter(entry => entry.picked).length;
  const room = Math.max(stageSize, picked + offered) - artists.length;
  let leave = state.stage.length - room;
  const stage = state.stage.filter(entry => entry.picked || leave-- <= 0);
  const ids = new Set(artists.map(artist => artist.id));
  return { stage: [...stage, ...artists.map(artist => bubble(artist, near))], pool: state.pool.filter(artist => !ids.has(artist.id)), seen: [...state.seen, ...ids] };
}

/** @param {Stage} state @param {number} id @returns {Stage} */
export const togglePicked = (state, id) => ({ ...state, stage: state.stage.map(entry => (entry.id === id ? { ...entry, picked: !entry.picked } : entry)) });

/** Those like one that was picked: the first ones that have not been there yet. @param {Stage} state @param {number} id @param {TasteArtist[]} related */
export function bringSimilar(state, id, related) {
  if (!state.stage.some(entry => entry.id === id && entry.picked)) return state;
  const seen = new Set(state.seen);
  return enter(state, related.filter(artist => !seen.has(artist.id) && !nobody.test(artist.name)).slice(0, company), id);
}

/** Someone the listener does not want to see: another one comes instead. @param {Stage} state @param {number} id @returns {Stage} */
export function sendAway(state, id) {
  const left = { ...state, stage: state.stage.filter(entry => entry.id !== id) };
  return enter(left, state.pool.slice(0, 1), null);
}

/** Others in the place of all that are not picked. When there are no more, those who were there come back. @param {Stage} state @returns {Stage} */
export function showOthers(state) {
  const picked = state.stage.filter(entry => entry.picked);
  const count = Math.max(offered, stageSize - picked.length);
  const next = state.pool.slice(0, count);
  const away = state.stage.filter(entry => !entry.picked);
  return { stage: [...picked, ...next.map(artist => bubble(artist))], pool: [...state.pool.slice(count), ...away], seen: [...state.seen, ...next.map(artist => artist.id)] };
}

/** One found by its name comes in already picked. @param {Stage} state @param {TasteArtist} artist @returns {Stage} */
export function addPicked(state, artist) {
  if (state.stage.some(entry => entry.id === artist.id)) return { ...state, stage: state.stage.map(entry => (entry.id === artist.id ? { ...entry, picked: true } : entry)) };
  const entered = enter(state, [artist], null);
  return togglePicked(entered, artist.id);
}

/** @param {Stage} state */
export const pickedArtists = state => state.stage.filter(entry => entry.picked);

// ---- Their names.

/** How much room a name has across its bubble, which measures 136: no line of it touches the edge, not even the lowest one. */
export const nameRoom = 104;
// A word longer than this is cut in two: whole, it would be too small to be read.
const longWord = 13;

// What the letters of a bold name take, in parts of their size.
/** @param {string} word */
const extent = word => [...word].reduce((sum, letter) => sum + (/[ijltfrI.,'’\s]/.test(letter) ? .36 : /[mwMW@]/.test(letter) ? .88 : /\p{Lu}/u.test(letter) ? .72 : .58), 0);

/** A very long word in two parts, after a vowel near its middle. @param {string} word */
function parted(word) {
  if (word.length <= longWord) return word;
  const middle = Math.round(word.length / 2);
  const ends = [...word].map((letter, index) => index).filter(index => index > 2 && index < word.length - 3 && /[aeiouáéíóú]/i.test(word[index]) && !/[aeiouáéíóú]/i.test(word[index + 1]));
  const end = ends.sort((a, b) => Math.abs(a + 1 - middle) - Math.abs(b + 1 - middle))[0] ?? middle - 1;
  return `${word.slice(0, end + 1)}-\n${word.slice(end + 1)}`;
}

/** The name of an artist as it is written on their bubble, and how large: at most in two lines. @param {string} name */
export function nameOnBubble(name) {
  const text = name.trim().split(/\s+/).map(parted).join(' ');
  const words = text.split(/\s+/);
  const longest = Math.max(...words.map(extent));
  const size = Math.floor(Math.min(20, nameRoom / longest, words.length > 1 ? 1.7 * nameRoom / extent(words.join(' ')) : 20));
  return { text, size: Math.max(12, size) };
}

// ---- How they move.

/** @typedef {{ id: number, x: number, y: number, vx: number, vy: number, r: number, vr: number, to: number, turn: number }} Body */

const gap = 5;
const grown = 1.42;
// The part of the place the bubbles cover, and the least a middle one measures, so that its name can be read.
const covered = .56;
const least = 26;

// Not two are alike: a little more or less for each one.
/** @param {Bubble} bubble */
const weightOf = ({ id, picked }) => (picked ? grown : .9 + (id * 7 % 10) / 40);
/** @param {Bubble[]} stage */
const squares = stage => stage.reduce((sum, entry) => sum + weightOf(entry) ** 2, 0);

/** How large each bubble is: together they fill a good part of the place, whatever its size and however many there are. @param {Bubble[]} stage @param {number} width @param {number} height */
export function bubbleSizes(stage, width, height) {
  const base = Math.max(least, Math.min(64, Math.sqrt(covered * width * height / (Math.PI * Math.max(1, squares(stage))))));
  return stage.map(entry => ({ id: entry.id, near: entry.near, to: base * weightOf(entry) }));
}

/** How tall their place has to be at least: with many picked, on a narrow phone, they would not fit. @param {Bubble[]} stage @param {number} width */
export const roomFor = (stage, width) => Math.ceil(Math.PI * squares(stage) * least * least / (covered * Math.max(1, width)));

/**
 * The bodies of those who are there now: the ones that were go on from where they are, and a new one starts from nothing beside whom it came
 * with, or round the middle. @param {Body[]} bodies @param {{ id: number, near: number | null, to: number }[]} wanted @param {number} width @param {number} height @returns {Body[]}
 */
export function enterBodies(bodies, wanted, width, height) {
  'worklet';
  return wanted.map(({ id, near, to }, index) => {
    const before = bodies.find(body => body.id === id);
    if (before) return { ...before, to };
    const beside = near === null ? undefined : bodies.find(body => body.id === near);
    const turn = index * 2.4;
    const far = beside ? beside.r : Math.min(width, height) * (.2 + .3 * ((index * 5 % 8) / 8));
    return { id, x: (beside ? beside.x : width / 2) + Math.cos(turn) * far, y: (beside ? beside.y : height / 2) + Math.sin(turn) * far, vx: 0, vy: 0, r: beside ? 4 : to * .3, vr: 0, to, turn };
  });
}

/**
 * One frame: each bubble goes softly to the middle, sways, grows with a spring towards its size, and none stands on another nor leaves its
 * place. @param {Body[]} bodies @param {number} width @param {number} height @param {number} seconds @param {number} now @returns {Body[]}
 */
export function moveBodies(bodies, width, height, seconds, now) {
  'worklet';
  const slow = Math.exp(-2.6 * seconds);
  // They gather in the shape of their place, not in a circle.
  const across = 1.5 * Math.min(1, height / width);
  const down = 1.5 * Math.min(1, width / height);
  const next = bodies.map(body => {
    const vr = (body.vr + (body.to - body.r) * 150 * seconds) * Math.exp(-15 * seconds);
    const vx = (body.vx + ((width / 2 - body.x) * across + Math.cos(now * .5 + body.turn) * 9) * seconds) * slow;
    const vy = (body.vy + ((height / 2 - body.y) * down + Math.sin(now * .6 + body.turn * 1.7) * 9) * seconds) * slow;
    return { ...body, vr, vx, vy, r: Math.max(1, body.r + vr * seconds), x: body.x + vx * seconds, y: body.y + vy * seconds };
  });
  for (let round = 0; round < 4; round++) {
    for (let one = 0; one < next.length; one++) {
      for (let other = one + 1; other < next.length; other++) {
        const a = next[one];
        const b = next[other];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const far = Math.sqrt(dx * dx + dy * dy) || .01;
        const over = a.r + b.r + gap - far;
        if (over <= 0) continue;
        // The larger one moves less, and both lose a little of the speed with which they met.
        const share = b.r * b.r / (a.r * a.r + b.r * b.r);
        const [ux, uy] = [dx / far, dy / far];
        a.x -= ux * over * share;
        a.y -= uy * over * share;
        b.x += ux * over * (1 - share);
        b.y += uy * over * (1 - share);
        const meet = ((b.vx - a.vx) * ux + (b.vy - a.vy) * uy) * .5;
        if (meet < 0) {
          a.vx += ux * meet * share;
          a.vy += uy * meet * share;
          b.vx -= ux * meet * (1 - share);
          b.vy -= uy * meet * (1 - share);
        }
      }
    }
    for (const body of next) {
      body.x = Math.max(body.r, Math.min(width - body.r, body.x));
      body.y = Math.max(body.r, Math.min(height - body.r, body.y));
    }
  }
  return next;
}
