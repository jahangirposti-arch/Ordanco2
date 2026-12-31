import React from 'react';
import { StyleSheet, View } from 'react-native';
import { genreHues, genreTones } from '../theme/tokens.js';
import { BrandArcs } from './BrandArcs.js';

/**
 * How the arcs of the logo lie in a tile, in points of it: always running off its end and under the first line of the name, so that a
 * long one does not go through them, and each time turned another way. With the colours, thirty tiles go by before one is repeated.
 */
const poses = Object.freeze([
  { size: 116, right: -34, top: 36, turn: 0 },
  { size: 150, right: -58, top: 34, turn: 118 },
  { size: 92, right: -12, top: 40, turn: 214 },
  { size: 176, right: -92, top: 32, turn: 62 },
  { size: 132, right: -22, top: 48, turn: 292 },
]);
// The width of a tile on a phone, two to a row: a page opens from it, and starts as the same drawing.
const drawnFor = 182;

/** The colour of a genre, for its page: the one of the tile in place `look`. */
export const genreHue = look => genreHues[look % genreHues.length];

/** The look of a genre that was not opened from a tile: always the same one for its name. @param {string} name */
export function genreLook(name) {
  let sum = 0;
  for (const letter of String(name ?? '')) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return sum % (genreHues.length * poses.length);
}

/**
 * The drawing of a genre: that of the tile in place `look`, or that of the head of its page, `width` wide, where the colour shows whole
 * in every theme. The arcs of the page are where those of the tile end up as it grows, and `sweep` has them arrive turning instead.
 * @param {{ look: number, scheme: string, width?: number, sweep?: boolean }} props
 */
export function GenreArt({ look, scheme, width, sweep = false }) {
  const { ground, arcs, veil } = genreTones(width ? 'dark' : scheme)[look % genreHues.length];
  const { size, right, top, turn } = poses[look % poses.length];
  const zoom = width ? width / drawnFor : 1;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: width ? genreHue(look) : ground }]}>
      <View style={[ui.arcs, { top: top * zoom, right: right * zoom, opacity: veil, transform: [{ rotate: `${turn}deg` }] }]}>
        <BrandArcs size={Math.round(size * zoom)} tint={arcs} sweep={sweep} />
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  arcs: { position: 'absolute' },
});
