/**
 * The name of a station, out of what its owner wrote in the directory, which is often made to be found and not to be read: signs to come
 * first in a list, every genre there is, how it is coded ("0R - PIANO JAZZ LOUNGE || Jazz, Piano, Lounge…", "Radio Swiss Jazz (AAC 192)").
 */

// Signs in front of the name; a "#" goes only when it is not of a number: "#1 Splash".
const signs = /^(?:[\s\-–—_*.:|!~=+>»•★☆✔]|#(?!\d))+/u;
// "0R - ", "0 N - ": nothing but a way to come before the letters.
const first = /^0\s?\p{Lu}?\s*[-–—]\s+(?=\p{L})/u;
const codec = '(?:mp3|aac\\+?|he-?aac(?:v2)?|ogg|opus|flac|vorbis)';
const rate = '\\d{2,4}\\s?k(?:bps|bit/s|b/s|b)?';
// How it is coded, in brackets or at the end.
const bracketed = new RegExp(`\\s*[([](?:\\s|,|/|-|${codec}|${rate}|\\d{2,4})+[)\\]]`, 'giu');
const coded = new RegExp(`(?:[\\s-]+(?:${codec}|${rate}))+\\s*$`, 'iu');

/** @param {string} given @returns {string} */
export function stationName(given) {
  const whole = given.replace(/\s+/g, ' ').trim();
  let name = whole.replace(signs, '').replace(first, '');
  // What goes after these is no longer the name.
  name = name.split(/\s*\|\|\s*|\s+-{2,}\s+/)[0];
  // Nor is a list of what it plays, whatever comes before it.
  name = name.replace(/\s*(?:\s[-–—|]\s|:\s)(?=[^,]*,).*$/u, '');
  name = name.replace(/\s*-+>\s*/g, ' · ').replace(bracketed, '').replace(coded, '').trim();
  return /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(name) ? name : whole;
}
