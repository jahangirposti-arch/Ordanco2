import { alpha, palettes } from './tokens.js';

/**
 * The colour of a picture, for a page that takes its whole palette from one (an artist, an album, a playlist). expo-image gives a
 * picture's thumbhash, whose first three bytes hold its average colour; no pixel ever reaches JavaScript.
 */
const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** The average colour of a base64 thumbhash as `[r, g, b]` from 0 to 1, or null. */
export function averageColor(thumbhash) {
  const digits = Array.from(String(thumbhash ?? '').slice(0, 4), char => base64.indexOf(char));
  if (digits.length < 4 || digits.some(digit => digit < 0)) return null;
  const bytes = digits.reduce((value, digit) => value * 64 + digit, 0);
  const header = (bytes >> 16) | (bytes & 0xff00) | ((bytes & 0xff) << 16);
  const l = (header & 63) / 63;
  const p = ((header >> 6) & 63) / 31.5 - 1;
  const q = ((header >> 12) & 63) / 31.5 - 1;
  const b = l - 2 / 3 * p;
  const r = (3 * l - b + q) / 2;
  return [r, r - q, b].map(value => clamp(value, 0, 1));
}

/** A #RRGGBB colour as `[r, g, b]` from 0 to 1. */
export function rgbOf(hex) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
}

function hueAndSaturation([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const range = max - min;
  if (!range) return { hue: 0, saturation: 0 };
  const light = (max + min) / 2;
  const hue = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { hue: hue * 60, saturation: range / (1 - Math.abs(2 * light - 1)) };
}

function bytesOf(text) {
  const bytes = [];
  let bits = 0;
  let held = 0;
  for (const char of text) {
    const digit = base64.indexOf(char);
    if (digit < 0) break;
    held = (held << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((held >> bits) & 255);
    }
  }
  return bytes;
}

/** The picture a thumbhash stands for, as a blurred grid of `size` × `size` colours. */
function pixelsOf(thumbhash, size) {
  const bytes = bytesOf(String(thumbhash ?? ''));
  if (bytes.length < 5) return [];
  const [head, tail] = [bytes[0] | (bytes[1] << 8) | (bytes[2] << 16), bytes[3] | (bytes[4] << 8)];
  const hasAlpha = head >> 23;
  const landscape = tail >> 15;
  const long = hasAlpha ? 5 : 7;
  let index = (hasAlpha ? 6 : 5) * 2;
  // A channel: its mean, then the weights of its cosine waves, half a byte each.
  const channel = (mean, columns, rows, scale) => {
    const waves = [];
    for (let y = 0; y < rows; y++) {
      for (let x = y ? 0 : 1; x * rows < columns * (rows - y); x++) {
        const weight = ((bytes[index >> 1] ?? 0) >> ((index & 1) * 4)) & 15;
        waves.push([x, y, (weight / 7.5 - 1) * scale * 2]);
        index++;
      }
    }
    return (u, v) => waves.reduce((sum, [x, y, weight]) => sum + weight * Math.cos(Math.PI * u * x) * Math.cos(Math.PI * v * y), mean);
  };
  const l = channel((head & 63) / 63, Math.max(3, landscape ? long : tail & 7), Math.max(3, landscape ? tail & 7 : long), ((head >> 18) & 31) / 31);
  const p = channel(((head >> 6) & 63) / 31.5 - 1, 3, 3, ((tail >> 3) & 63) / 63 * 1.25);
  const q = channel(((head >> 12) & 63) / 31.5 - 1, 3, 3, ((tail >> 9) & 63) / 63 * 1.25);
  const pixels = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [(x + .5) / size, (y + .5) / size];
      const [light, yellow, red] = [l(u, v), p(u, v), q(u, v)];
      const b = light - 2 / 3 * yellow;
      const r = (3 * light - b + red) / 2;
      pixels.push([r, r - red, b].map(value => clamp(value, 0, 1)));
    }
  }
  return pixels;
}

/** How light the top of a picture is, from 0 (black) to 1 (white): what the clock and the buttons have behind them. */
export function topLight(thumbhash) {
  const size = 12;
  const top = pixelsOf(thumbhash, size).slice(0, size * 3);
  return top.length ? top.reduce((sum, [r, g, b]) => sum + .2126 * r + .7152 * g + .0722 * b, 0) / top.length : .5;
}

const hueBands = 12;

/**
 * The colours a picture is remembered by: `main`, that of its most colourful band of hues (a plain average turns a cover of blue and orange
 * into grey), and `second`, that of another band that is really in it, or null. A picture with hardly any colour gives its average.
 */
export function pictureColors(thumbhash) {
  const colors = pixelsOf(thumbhash, 12).map(rgb => ({ rgb, weight: (Math.max(...rgb) - Math.min(...rgb)) ** 2, hue: hueAndSaturation(rgb).hue }));
  const vivid = colors.filter(color => color.weight > .012);
  if (!vivid.length || vivid.length < colors.length * .06) return { main: averageColor(thumbhash), second: null };
  const bandOf = hue => Math.floor(hue / 360 * hueBands) % hueBands;
  const bands = Array(hueBands).fill(0);
  for (const color of vivid) bands[bandOf(color.hue)] += color.weight;
  const near = bands.map((own, band) => own + (bands[(band + 1) % hueBands] + bands[(band + hueBands - 1) % hueBands]) / 2);
  const best = near.indexOf(Math.max(...near));
  const colorOf = middle => {
    const chosen = vivid.filter(color => [0, 1, hueBands - 1].includes((bandOf(color.hue) - middle + hueBands) % hueBands));
    const total = chosen.reduce((sum, color) => sum + color.weight, 0);
    return [0, 1, 2].map(part => chosen.reduce((sum, color) => sum + color.rgb[part] * color.weight, 0) / total);
  };
  // Another colour, not a shade of the first: at least two bands away, and more than a speck.
  const others = bands.map((own, band) => (Math.min((band - best + hueBands) % hueBands, (best - band + hueBands) % hueBands) >= 2 ? own : 0));
  const other = Math.max(...others);
  return { main: colorOf(best), second: other > near[best] * .06 ? colorOf(others.indexOf(other)) : null };
}

/** The colour a picture is remembered by, alone. */
export const mainColor = thumbhash => pictureColors(thumbhash).main;

function hsl(hue, saturation, light) {
  const reach = saturation * Math.min(light, 1 - light);
  return '#' + [0, 8, 4].map(offset => {
    const k = (offset + hue / 30) % 12;
    const value = light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  }).join('');
}

function luminance(hex) {
  const [r, g, b] = rgbOf(hex)
    .map(value => (value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4));
  return .2126 * r + .7152 * g + .0722 * b;
}

export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + .05) / (dark + .05);
}

/**
 * The colour of a picture for what is drawn straight on `paper`: its own hue, as light or as dark as it has to be to stand out there.
 * A picture that has not been seen yet, or without colour, gives `plain`.
 * @param {number[] | null} rgb @param {string} paper @param {string} plain
 */
export function toneOn(rgb, paper, plain) {
  const { hue, saturation } = rgb ? hueAndSaturation(rgb) : { hue: 0, saturation: 0 };
  if (saturation < .08) return plain;
  const vivid = clamp(saturation * 1.4, .4, .68);
  const step = luminance(paper) > .3 ? -.01 : .01;
  let light = .58;
  while (light > .1 && light < .94 && contrast(hsl(hue, vivid, light), paper) < 4.5) light += step;
  return hsl(hue, vivid, light);
}

/**
 * A dark palette in the hue of a picture: its paper is the colour the picture dissolves into, and `action` the fill of
 * the main button, as bright as light text on it allows. A picture without colour gets greys, and a cream button.
 * @param {number[] | null} rgb @returns {typeof palettes.dark & { action: string, onAction: string }}
 */
export function tonedPalette(rgb) {
  const base = palettes.dark;
  if (!rgb) return { ...base, action: base.ink, onAction: base.paper, glassSurface: alpha(base.paper, .5) };
  const { hue, saturation } = hueAndSaturation(rgb);
  const grey = saturation < .08;
  const deep = grey ? saturation : clamp(saturation * 1.25, .16, .46);
  const shade = light => hsl(hue, deep, light);
  const vivid = grey ? saturation : clamp(saturation * 1.4, .34, .62);
  let light = .58;
  while (light > .2 && contrast(hsl(hue, vivid, light), base.ink) < 4.5) light -= .01;
  const paper = shade(.15);
  return {
    ...base, paper, wash: shade(.21), dark: shade(.24), elevated: shade(.31), line: shade(.22), lineStrong: shade(.4),
    soft: hsl(hue, deep * .5, .8), faint: hsl(hue, deep * .4, .72), accent: hsl(hue, grey ? 0 : .6, .82), onAccent: paper,
    accentSoft: alpha(hsl(hue, vivid, .7), .16), glass: alpha(paper, .985), glassVeil: alpha(paper, .6), glassSurface: alpha(paper, .5),
    glassDense: alpha(paper, .5), glassBed: alpha(shade(.21), .42), glassTint: shade(.25), glow: shade(.18),
    action: grey ? base.ink : hsl(hue, vivid, light), onAction: grey ? paper : base.ink,
  };
}

/** A colour some of the way to another. @param {string} from @param {string} to @param {number} share */
export function between(from, to, share) {
  const [a, b] = [rgbOf(from), rgbOf(to)];
  return '#' + a.map((value, part) => Math.round((value + (b[part] - value) * share) * 255).toString(16).padStart(2, '0')).join('');
}

/**
 * The colours of a name written large on `paper`, out of the picture above it: `bright` is its main colour and `second` the other one it has
 * or, when it only has one, a paler shade of the same; `deep` is for what is behind both. A picture without colour has three greys.
 * @param {number[]} main @param {number[] | null | undefined} other @param {string} paper
 */
export function letterColors(main, other, paper) {
  const light = luminance(paper) > .3;
  const own = hueAndSaturation(main);
  if (own.saturation < .08) return light ? { bright: '#5c5c5c', second: '#7a7a7a', deep: '#a3a3a3' } : { bright: '#d2d2d2', second: '#979797', deep: '#5f5f5f' };
  // As vivid as in the picture, a little more so because letters are thin, and as light as a text that large has to be to stand out.
  const on = ({ hue, saturation }, from) => {
    const vivid = clamp(saturation * 1.6, .44, .86);
    let tone = from;
    while (tone > .08 && tone < .95 && contrast(hsl(hue, vivid, tone), paper) < 4.5) tone += light ? -.01 : .01;
    return hsl(hue, vivid, tone);
  };
  const bright = on(own, .6);
  const vivid = clamp(own.saturation, .2, .6);
  let deep = light ? .8 : .24;
  while (deep > .1 && deep < .9 && contrast(hsl(own.hue, vivid, deep), paper) < 1.9) deep += light ? -.01 : .01;
  return { bright, second: other ? on(hueAndSaturation(other), .6) : between(bright, light ? '#000000' : '#ffffff', light ? .45 : .6), deep: hsl(own.hue, vivid, deep) };
}

/**
 * The colour of the button that plays a page, with the paper of the page for what is written on it: the one its name is written in or,
 * without a picture or with one in black and white, the ink of the theme.
 * @param {{ main: number[], second?: number[] | null } | null | undefined} picture @param {{ ink: string, paper: string }} palette
 */
export function playTone(picture, { ink, paper }) {
  // How far apart its channels are, and not how saturated it is: next to black, the little a thumbhash is off by would pass for a colour.
  if (!picture || Math.max(...picture.main) - Math.min(...picture.main) < .08) return ink;
  return letterColors(picture.main, picture.second, paper).bright;
}
