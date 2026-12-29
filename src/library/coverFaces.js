import { Platform } from 'react-native';
import { artistFaces } from '../theme/artistFaces.js';
import { fonts } from '../theme/tokens.js';
import { coverFonts } from './coverDesign.js';

/** @typedef {{ fontFamily?: string, fontWeight?: import('react-native').TextStyle['fontWeight'], textTransform?: 'uppercase', spacing?: number }} Face `spacing` is a share of the size */

const android = Platform.OS === 'android';
/** One face for the iPhone, by its own name, and another for Android, by the name of its family. @param {Face} apple @param {Face} other @returns {Face} */
const either = (apple, other) => (android ? other : apple);
const capitals = /** @type {const} */ ('uppercase');

/**
 * How each type face of coverDesign.js is asked for. The brand's come with the app and the rest with the phone: the iPhone brings
 * a good many, and one that a system did not have would be drawn with its usual face.
 * @type {Record<string, Face>}
 */
const faces = {
  display: { fontFamily: fonts.display, spacing: -.02 },
  italic: { fontFamily: fonts.displayItalic, spacing: -.02 },
  bold: { fontWeight: '800', spacing: -.025 },
  rounded: { fontFamily: 'ui-rounded', fontWeight: '900', spacing: -.02 },
  condensed: either({ fontFamily: 'SystemCondensed', fontWeight: '900', spacing: -.01 }, { fontFamily: 'sans-serif-condensed', fontWeight: '700', spacing: -.01 }),
  wide: { fontWeight: '700', textTransform: capitals, spacing: .2 },
  thin: { fontWeight: '200', spacing: -.02 },
  modern: { fontFamily: 'AvenirNext-Heavy', spacing: -.02 },
  poster: { fontFamily: 'Futura-CondensedExtraBold', textTransform: capitals },
  impact: { fontFamily: 'Impact' },
  industrial: { fontFamily: 'DINCondensed-Bold', textTransform: capitals, spacing: .01 },
  ultra: { fontFamily: 'GillSans-UltraBold', spacing: -.02 },
  editorial: either({ fontFamily: 'ui-serif', fontWeight: '800', spacing: -.02 }, { fontFamily: 'serif', fontWeight: '700', spacing: -.02 }),
  magazine: { fontFamily: 'Didot-Bold', spacing: -.02 },
  engraved: either({ fontFamily: 'Copperplate-Bold' }, { fontFamily: 'sans-serif-smallcaps' }),
  typewriter: either({ fontFamily: 'AmericanTypewriter-Bold', spacing: -.02 }, { fontFamily: 'serif-monospace' }),
  mono: { fontFamily: fonts.mono, textTransform: capitals, spacing: .05 },
  script: either({ fontFamily: 'SnellRoundhand-Black' }, { fontFamily: 'cursive', fontWeight: '700' }),
  marker: either({ fontFamily: 'MarkerFelt-Wide' }, { fontFamily: 'casual' }),
  hand: { fontFamily: 'Noteworthy-Bold' },
  chalk: { fontFamily: 'Chalkduster' },
};

/** Those that Windows brings, which are others. @type {Record<string, Face>} */
const windowsFaces = {
  rounded: { fontFamily: 'Trebuchet MS', fontWeight: '900', spacing: -.02 },
  condensed: { fontFamily: 'Bahnschrift Condensed, Bahnschrift', fontWeight: '700', spacing: -.01 },
  thin: { fontFamily: 'Segoe UI Light, Segoe UI', fontWeight: '200', spacing: -.02 },
  modern: { fontFamily: 'Corbel', fontWeight: '700', spacing: -.02 },
  poster: { fontFamily: 'Impact', textTransform: capitals, spacing: -.01 },
  industrial: { fontFamily: 'Bahnschrift SemiCondensed, Bahnschrift', fontWeight: '700', textTransform: capitals, spacing: .01 },
  ultra: { fontFamily: 'Segoe UI Black, Segoe UI', fontWeight: '900', spacing: -.04 },
  editorial: { fontFamily: 'Georgia', fontWeight: '700', spacing: -.02 },
  magazine: { fontFamily: 'Palatino Linotype', fontWeight: '700', spacing: -.02 },
  engraved: { fontFamily: 'Constantia', fontWeight: '700', textTransform: capitals, spacing: .04 },
  typewriter: { fontFamily: 'Courier New', fontWeight: '700', spacing: -.02 },
  script: { fontFamily: 'Gabriola', fontWeight: '700' },
  marker: { fontFamily: 'Ink Free', fontWeight: '700' },
  hand: { fontFamily: 'Segoe Print', fontWeight: '700', spacing: -.02 },
  chalk: { fontFamily: 'Segoe Script', fontWeight: '700', spacing: -.03 },
};
if (Platform.OS === 'web') Object.assign(faces, windowsFaces);

// A window keeps a text of one line as wide as its place, and this one gets out of it at both sides.
const wider = Platform.OS === 'web' ? { maxWidth: /** @type {any} */ ('none') } : null;

/** One of those that come in a file (useCoverFont). What gets out of its letters has room at both sides, where an iPhone would cut it. */
function drawnStyle(font, size, tight) {
  const { side, up, ascent, descent, down } = artistFaces[font];
  const line = lineOf.get(font) ?? 1.2;
  return { fontFamily: 'Artist' + font, fontWeight: /** @type {const} */ ('normal'), letterSpacing: 0, fontSize: size, includeFontPadding: false,
    lineHeight: size * (tight ? Math.min(line, Math.max(1, 2 * up - ascent + descent, 2 * down + ascent - descent)) : line),
    paddingHorizontal: size * side, marginHorizontal: -size * side, ...wider };
}

const lineOf = new Map(coverFonts.map(font => [font.id, font.line ?? 1.12]));

/** The style of a text in one of the faces, at a size. `tight` brings its lines together, for the title of a poster. */
export function faceStyle(font, size, tight = false) {
  if (Object.hasOwn(artistFaces, font)) return drawnStyle(font, size, tight);
  const { spacing = 0, ...face } = faces[font] ?? faces.bold;
  return { ...face, letterSpacing: size * spacing, fontSize: size, lineHeight: size * ((lineOf.get(font) ?? 1.12) - (tight ? .14 : 0)) };
}
