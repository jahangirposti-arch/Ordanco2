import { contrast, rgbOf } from './coverTone.js';

// How much of the cover that sounds there can be in it, by day and by night, and what is left of it for each thing that could not be read.
const most = { light: .3, dark: .26 };
const step = .02;

/** @param {number[]} rgb */
const hexOf = rgb => '#' + rgb.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, '0')).join('');
/** @param {number[]} a @param {number[]} b @param {number} share of the second */
const mix = (a, b, share) => a.map((value, at) => value + (b[at] - value) * share);

/**
 * The colour of the table the pages of a computer lie on: a shade of the theme, with something of the cover that sounds
 * (`rgb`), as if the record lit the room. It never takes so much of it that what is written on it is hard to read.
 * @param {{ paper: string, wash: string, dark: string, ink: string, soft: string, accent: string }} palette
 * @param {number[] | null} rgb @param {boolean} light whether it is day
 */
export function deskTone(palette, rgb, light) {
  const bare = light ? mix(rgbOf(palette.wash), rgbOf(palette.dark), .5) : palette.paper === '#000000' ? rgbOf(palette.wash) : mix(rgbOf(palette.paper), [0, 0, 0], .42);
  if (!rgb) return hexOf(bare);
  // By night only its hue is wanted: a white cover would turn the room grey.
  const top = Math.max(...rgb, .001);
  const lit = light ? mix(rgb, [1, 1, 1], .25) : rgb.map(value => value / top * .5);
  for (let share = light ? most.light : most.dark; share > 0; share -= step) {
    const tone = hexOf(mix(bare, lit, share));
    if (contrast(palette.soft, tone) >= 5 && contrast(palette.accent, tone) >= 4.5 && contrast(palette.ink, tone) >= 9) return tone;
  }
  return hexOf(bare);
}
