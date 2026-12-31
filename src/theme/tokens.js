import { Platform } from 'react-native';
import { cubicBezier, Easing } from 'react-native-reanimated';
import { coverIndex } from './coverIndex.js';

/**
 * Ondarco design tokens — "Onda" (wave). Every screen reads colour, type, space, radius and motion from here.
 *
 * The world comes from the logo: two arcs of a sound wave curling round a point, like a record seen from above.
 * Its two colours are the brand: a deep sea teal and the cream of an unprinted sleeve. At night (the default) the
 * room is the logo's deep teal with cream type; by day it turns the other way, cream paper with teal ink.
 * The logo's teal marks the selected tab, settings and playback. A lighter tint holds its contrast on dark
 * surfaces. Primary controls use cream discs and pills at night and teal ones by day. The cover of what is
 * playing lights the top of each screen and the player (see AmbientLight).
 *
 * Type, three voices: Instrument Serif speaks for the app (tab titles, the greeting, the song in Now Playing, the
 * name of a mix), with its italic for the one word that matters; the platform face (SF Pro / Roboto) carries
 * every list, button and paragraph; IBM Plex Mono writes the small labels (dates, kinds, "VER TODO").
 *
 * Glass roles (all drawn by components/LiquidGlass.jsx). Regular iOS 26 glass uses the system material.
 * Dialogs can use glassDense. iOS before 26 gets glassSurface with a 1 pt glassStroke. Android and Windows see the page through a
 * lens (`optics`) in glassTint, with the light of glassRim along its edge and glassShadow under what floats. glassBed is what the dock has
 * behind its native glass, with a glassEdge hairline. listFill is the dense well of a row inside glass.
 * glassHighlight lights what is chosen among a few on native glass.
 *
 * Colour roles keep their historical names (paper, ink, soft, line, wash, dark) so every component stays
 * valid. `track` is the groove of a switch that is off. `sea` is what stands in for a picture
 * nobody has given (an artist, the listener): dark in every palette, with `seaInk` over it. Secondary text (`soft`, `faint`) keeps 4.5:1 on `paper` and `wash` in every palette (see tests/tokens).
 */
export const brand = Object.freeze({ teal: '#0D3030', tealOnDark: '#80C7C7', cream: '#F3EEE6' });

// The logo's teal, lifted at the top and deepened below, lit from one side.
const tide = ['#2E6F69', brand.teal, '#061717'];

export const palettes = {
  // Night is the logo's teal, taken down towards black, with its cream: the mirror of the day palette.
  dark: {
    paper: '#061B1B', wash: '#0B2525', dark: '#112E2D', elevated: '#163634',
    ink: '#F6F2EB', soft: '#BDC8C3', faint: '#9DADA8', line: '#102C2B', lineStrong: '#36615E', track: '#6A807B',
    accent: brand.tealOnDark, onAccent: brand.teal, accentSoft: alpha(brand.tealOnDark, .15), danger: '#FF8A9A',
    glass: 'rgba(11, 37, 37, .985)', glassVeil: 'rgba(7, 30, 30, .66)',
    glassEdge: 'rgba(246, 242, 235, .12)', glassHighlight: 'rgba(246, 242, 235, .16)',
    glassSurface: 'rgba(14, 43, 42, .94)', glassStroke: 'rgba(246, 242, 235, .14)', glassDense: 'rgba(7, 30, 30, .5)', glassBed: 'rgba(11, 37, 37, .4)', listFill: 'rgba(246, 242, 235, .07)',
    glassTint: '#123A39', glassRim: 'rgba(240, 250, 246, .62)', glassShadow: '0 1px 2px rgba(0, 8, 8, .3), 0 10px 28px rgba(0, 8, 8, .42)',
    scrim: 'rgba(1, 10, 10, .66)', glow: '#082222', shadow: '#000000', sea: tide, seaInk: brand.cream,
  },
  light: {
    paper: brand.cream, wash: '#E5EBE6', dark: '#D5E0DA', elevated: '#F7F9F6',
    ink: '#0A2423', soft: '#41504D', faint: '#52605C', line: '#D6E0DA', lineStrong: '#B9C9C1', track: '#738079',
    accent: brand.teal, onAccent: '#FFFFFF', accentSoft: alpha(brand.teal, .09), danger: '#A3123A',
    glass: 'rgba(247, 249, 246, .985)', glassVeil: 'rgba(247, 249, 246, .74)',
    glassEdge: 'rgba(10, 36, 35, .09)', glassHighlight: 'rgba(255, 255, 255, .9)',
    glassSurface: 'rgba(247, 249, 246, .94)', glassStroke: 'rgba(13, 43, 42, .12)', glassDense: 'rgba(247, 249, 246, .72)', glassBed: 'rgba(255, 255, 255, .34)', listFill: 'rgba(13, 43, 42, .05)',
    glassTint: '#FDFEFC', glassRim: 'rgba(255, 255, 255, .96)', glassShadow: '0 1px 2px rgba(10, 36, 35, .1), 0 10px 26px rgba(10, 36, 35, .17)',
    scrim: 'rgba(8, 24, 23, .34)', glow: '#E1E9E3', shadow: '#0D2B2A', sea: tide, seaInk: brand.cream,
  },
  amoled: {
    paper: '#000000', wash: '#0F1212', dark: '#181D1D', elevated: '#222828',
    ink: '#F3EEE6', soft: '#B4BAB5', faint: '#8C948F', line: '#1A1F1F', lineStrong: '#474F4F', track: '#6B7474',
    accent: brand.tealOnDark, onAccent: brand.teal, accentSoft: alpha(brand.tealOnDark, .15), danger: '#FF7A8C',
    glass: 'rgba(10, 12, 12, .985)', glassVeil: 'rgba(10, 12, 12, .72)',
    glassEdge: 'rgba(243, 238, 230, .1)', glassHighlight: 'rgba(243, 238, 230, .15)',
    glassSurface: 'rgba(17, 21, 21, .95)', glassStroke: 'rgba(243, 238, 230, .13)', glassDense: 'rgba(10, 12, 12, .55)', glassBed: 'rgba(15, 18, 18, .42)', listFill: 'rgba(243, 238, 230, .06)',
    glassTint: '#1D2424', glassRim: 'rgba(243, 244, 240, .58)', glassShadow: '0 1px 2px rgba(0, 0, 0, .4), 0 10px 28px rgba(0, 0, 0, .5)',
    scrim: 'rgba(0, 0, 0, .72)', glow: '#000000', shadow: '#000000', sea: tide, seaInk: brand.cream,
  },
  // Black and polished silver: no colour but those of the covers. What is chosen is a cooler, bluer silver than the type.
  silver: {
    paper: '#000000', wash: '#0D0E10', dark: '#17191C', elevated: '#22252A',
    ink: '#F4F5F7', soft: '#B8BDC5', faint: '#8F959E', line: '#1A1C20', lineStrong: '#4B5058', track: '#6B717B',
    accent: '#AFC1D6', onAccent: '#0C1118', accentSoft: 'rgba(175, 193, 214, .16)', danger: '#FF7F90',
    glass: 'rgba(12, 13, 15, .985)', glassVeil: 'rgba(14, 15, 18, .7)',
    glassEdge: 'rgba(226, 232, 240, .16)', glassHighlight: 'rgba(226, 232, 240, .18)',
    glassSurface: 'rgba(20, 22, 25, .95)', glassStroke: 'rgba(226, 232, 240, .18)', glassDense: 'rgba(12, 13, 15, .55)', glassBed: 'rgba(18, 20, 23, .42)', listFill: 'rgba(226, 232, 240, .07)',
    glassTint: '#24282E', glassRim: 'rgba(232, 238, 246, .68)', glassShadow: '0 1px 2px rgba(0, 0, 0, .4), 0 10px 28px rgba(0, 0, 0, .5)',
    scrim: 'rgba(0, 0, 0, .72)', glow: '#000000', shadow: '#000000', sea: ['#4A505A', '#23272D', '#0E1013'], seaInk: '#F4F5F7',
  },
};

/**
 * The palette to draw with: the theme that was chosen or, following the system, the light one by day and `night` when it is dark.
 * @param {string} preference @param {string | null | undefined} system @param {string} [night]
 */
export function schemeFor(preference, system, night = 'dark') {
  if (preference !== 'system' && palettes[preference]) return preference;
  if (system === 'light') return 'light';
  return night !== 'light' && palettes[night] ? night : 'dark';
}

/** The same palette with every text and line one step stronger, for whoever asks for more contrast. */
export function strongPalette(palette) {
  return { ...palette, soft: palette.ink, faint: palette.soft, line: palette.lineStrong, lineStrong: palette.faint };
}

/**
 * The colours of the drawn covers (assets/covers, in this order; see Artwork.js), for a song without a usable image. The cover
 * is picked from its ID, so the same song always gets the same one. Their dark bases keep white type and the playback accent legible.
 */
export const fallbackCovers = Object.freeze([
  { base: '#46122A', edge: '#E56D38', glow: '#FBE9C4' }, // Sunset over the sea
  { base: '#5A1C3C', edge: '#CB3A62', glow: '#F0C9D3' }, // Three circles that overlap
  { base: '#141A48', edge: '#4259D3', glow: '#F8E3AC' }, // A road at night
  { base: '#4A2F0C', edge: '#E3A52F', glow: '#F6EBD0' }, // Arches
  { base: '#0C3A6B', edge: '#125AA3', glow: '#F2C659' }, // Waves
  { base: '#17452F', edge: '#3F8B5C', glow: '#CFE3C3' }, // Squares
  { base: '#6E1220', edge: '#DB2A41', glow: '#F7EFE2' }, // A record in two halves
  { base: '#1B1A17', edge: '#3E8C86', glow: '#7DCBC4' }, // Bars
]);

/**
 * The colours of the genres, a warm one beside a cool one in rows of two and of four: `ground` is the tile and `arcs` the mark in its
 * corner. By day the tile is the colour itself. At night a page full of them would outshine the covers: there the tile is a graphite
 * that only leans to its colour, and the arcs carry it. White type is legible on all of them.
 */
export const genreHues = Object.freeze(['#B5401F', '#1D7467', '#2B5B76', '#8A6420', '#5B4A8C', '#932A4B']);
const genreDay = Object.freeze(genreHues.map(ground => ({ ground, arcs: '#FFFFFF', veil: .28 })));
const genreNight = Object.freeze([
  { ground: '#33201A', arcs: '#E8785A', veil: .72 },
  { ground: '#16302C', arcs: '#4FB8A4', veil: .72 },
  { ground: '#1A2B36', arcs: '#69A9CF', veil: .72 },
  { ground: '#302817', arcs: '#D0A24C', veil: .72 },
  { ground: '#272338', arcs: '#A08EE0', veil: .72 },
  { ground: '#341C26', arcs: '#DB6C92', veil: .72 },
]);
/** @param {string} scheme */
export const genreTones = scheme => (scheme === 'light' ? genreDay : genreNight);
export const fallbackHues = Object.freeze(fallbackCovers.map(cover => cover.base));

/** The fallback colour of a track or collection, stable across launches. */
export function fallbackHue(entry) {
  return fallbackHues[coverIndex(entry)];
}

/** The whole fallback cover (base, edge and glow) of a track or collection, stable across launches. */
export function fallbackCover(entry) {
  return fallbackCovers[coverIndex(entry)];
}

/**
 * The brand faces, loaded at start-up in App.js. Each cut is its own family name so iOS and Android pick the exact
 * face instead of synthesising one; styles that use them set fontWeight to 'normal'.
 */
export const fonts = {
  display: 'OndarcoSerif',
  displayItalic: 'OndarcoSerifItalic',
  mono: 'OndarcoMono',
};

/**
 * The platform face carries the interface on a strict scale that follows Dynamic Type and font scale. `display`
 * and `title1` are the serif moments (tab titles, the greeting, the figures); `kicker` is the mono label
 * set above them. Every other role, section titles included, is the platform face.
 */
export const type = {
  display: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, fontWeight: 'normal', letterSpacing: -0.6 },
  title1: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, fontWeight: 'normal', letterSpacing: -0.3 },
  title2: { fontSize: 21, lineHeight: 26, fontWeight: '600', letterSpacing: -0.4 },
  title3: { fontSize: 18, lineHeight: 23, fontWeight: '600', letterSpacing: -0.2 },
  headline: { fontSize: 16, lineHeight: 21, fontWeight: '600', letterSpacing: -0.1 },
  body: { fontSize: 17, lineHeight: 23, fontWeight: '400' },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  subhead: { fontSize: 14, lineHeight: 19, fontWeight: '500' },
  footnote: { fontSize: 13, lineHeight: 17, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  micro: { fontSize: 11, lineHeight: 13, fontWeight: '600', letterSpacing: 0.1 },
  // A short label above a title ("Sonando ahora"), in sentence case: it names the content, it does not decorate it.
  overline: { fontSize: 13, lineHeight: 17, fontWeight: '600', letterSpacing: 0 },
  // The mono label of the identity: a date, a kind, "VER TODO". Short words only; screen readers get the words.
  kicker: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 14, fontWeight: 'normal', letterSpacing: 1.4, textTransform: 'uppercase' },
};

// The app is only a web page inside the window it has on Windows (desktop/). A mouse is more precise than a finger, so there the
// controls are smaller; and only what plays is round: everything else that is pressed is a key.
const desk = Platform.OS === 'web';
const keyCorner = 9;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
/** `round` is for what is always a capsule, and `key` for the buttons, which are one on a phone and a key on a computer. */
export const corner = { xs: 6, sm: 8, md: 12, lg: 16, xl: 24, xxl: 30, round: 999, key: desk ? keyCorner : 999 };
/** The corners of a button of this size that does not play anything. @param {number} size */
export const keyRadius = size => (desk ? Math.min(keyCorner, size / 2) : size / 2);
/** The row of a song: how tall it is, and its cover, alone and beside its place in a chart. */
export const songRow = Object.freeze({ height: desk ? 56 : 64, cover: 48, ranked: 44 });
/** How much of the row of a song goes to how long it is, where there is room to say it. */
export const lengthColumn = 62;
/**
 * The menus: on a computer they are small, dense and by the pointer, and the page behind them goes on as it was. `rule` is what the line
 * between two groups takes. On a phone one that is about a song or a list has it at its head, with its `cover` and two lines of `words`,
 * and what is asked for the most in keys under it (`tile`): it is `wide` then, and they are `side` away from its edges.
 */
export const menuSize = Object.freeze(desk
  ? { row: 34, padding: 6, width: 256, wide: 256, radius: 12, icon: 17, iconBox: 20, gap: 11, start: 14, end: 14, text: 13.5, line: 18, rule: 9, dims: false, clearance: 2, over: 6,
    tiles: false, side: 0, cover: 0, words: 0, under: 0, tile: 0 }
  : { row: 48, padding: 12, width: 268, wide: 300, radius: 36, icon: 22, iconBox: 26, gap: 14, start: 28, end: 20, text: 17, line: 23, rule: 13, dims: true, clearance: 14, over: 30,
    tiles: true, side: 16, cover: 48, words: 40, under: 14, tile: 64 });
/** The buttons at the head of an album, a playlist or an artist, and the chips. */
export const buttonSize = Object.freeze(desk ? { action: 38, chip: 30 } : { action: 48, chip: 36 });
/** Artwork corner radii grow with the cover so small thumbnails never look like pills. */
export function artworkRadius(size) {
  return size <= 48 ? 8 : size <= 72 ? 10 : size <= 180 ? 16 : 20;
}

/** Minimum touch target: 44 pt on iOS (HIG), 48 dp on Android (Material). With a mouse, 36. */
export const touch = Object.freeze({ min: desk ? 36 : Platform.OS === 'android' ? 48 : 44, comfortable: 48 });
export const blur = { mist: 16, ambientIOS: 90, ambientAndroid: 28 };

/**
 * The lens each glass of Android (modules/folio-glass) and of Windows (windowGlass.web.js) is, by what it is for, in points: how out of focus the page is behind it and, at its
 * rim, how wide the curve is and how far the page bends in it. `fringe` is how far apart it leaves the colours, `vivid` how strong they
 * are, `veil` how much there is of the colour of the glass and `shine` the light along the edge. `drop` is the lens over the open tab,
 * which has nothing written on it: that one is clear, and things are a little larger through it.
 */
export const optics = Object.freeze({
  floating: { blur: 9, depth: 20, bend: 26, fringe: .06, vivid: 1.45, veil: .5, shine: 1 },
  regular: { blur: 6, depth: 14, bend: 18, fringe: .05, vivid: 1.3, veil: .46, shine: .8 },
  clear: { blur: 3, depth: 14, bend: 20, fringe: .08, vivid: 1.2, veil: .2, shine: 1 },
  dialog: { blur: 18, depth: 16, bend: 16, fringe: .03, vivid: 1.5, veil: .68, shine: .7 },
  drop: { blur: 0, depth: 16, bend: 14, fringe: .1, vivid: 1, veil: 0, shine: 1, zoom: 1.1 },
});
/**
 * How much of what is behind glass gets through, from black to white: by night no light over `limit` and by day no shadow over it, so
 * that what is written on it is legible over any cover. It starts to be held back at `hold`.
 */
export const throughGlass = Object.freeze({ night: { hold: .26, limit: .46 }, day: { hold: .2, limit: .38 } });

/**
 * How long everything that moves takes, in ms: what answers a finger, a small change, the usual one, one that has to be noticed, a
 * sheet or a panel, what goes back to its place, a colour that becomes another one, and the bars of a chart, which grow. Only what is
 * not an answer to anything, as the cover that moves slowly while it sounds, has times of its own.
 */
export const durations = { press: 120, fast: 160, base: 200, emphasis: 260, sheet: 300, settle: 400, glide: 420, grow: 520 };
/** The springs, by what they move. Plain objects, safe to capture inside worklets. */
export const springs = {
  // What a finger holds down.
  press: { duration: 250, dampingRatio: 1 },
  // What goes to its place and stays there: a page, the player, the dock as it folds.
  settle: { duration: durations.settle, dampingRatio: 1 },
  // The same with the speed of the finger that has let it go.
  snap: { duration: durations.settle, dampingRatio: 0.8 },
  // What goes away: a little sooner than it came, and never past the edge.
  leave: { duration: 340, dampingRatio: 1, overshootClamping: true },
  // What opens over the page: a menu, which is small and has some life, and a card or a sheet, which are not.
  sheet: { duration: durations.sheet, dampingRatio: 0.8 },
  panel: { duration: durations.sheet, dampingRatio: 0.92 },
  // From one song to the next one, and the end of a drop that follows the other.
  reel: { duration: 460, dampingRatio: 0.92 },
  // The thumb of a track, which goes to where it was touched.
  thumb: { duration: durations.fast, dampingRatio: 1, overshootClamping: true },
  // The lines of a song, which come up to be read.
  read: { duration: 620, dampingRatio: 1 },
  // The joy of something done: a tab that is chosen, a heart. And the give of a piece of glass that is pulled.
  hop: { duration: 420, dampingRatio: 0.5 },
  give: { duration: 500, dampingRatio: 0.5 },
};
/** Timing curves for withTiming and layout animations; also safe inside worklets. */
export const curves = {
  linear: Easing.linear,
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
  easeInOut: Easing.bezier(0.77, 0, 0.175, 1),
  easeSheet: Easing.bezier(0.32, 0.72, 0, 1),
};
/**
 * The full motion vocabulary for React-side code. Worklets must import `springs`, `curves` and
 * `durations` instead: the CSS curves here cannot be copied to the UI runtime.
 */
export const motion = {
  duration: durations,
  cssEaseOut: cubicBezier(0.23, 1, 0.32, 1),
  cssEaseInOut: cubicBezier(0.77, 0, 0.175, 1),
  ...curves,
  spring: springs,
};

/** Light shadows are reserved for the cover in Now Playing and floating chrome. */
export function elevation(level, color) {
  if (!level) return null;
  const config = level === 1
    ? { shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 }
    : { shadowOpacity: 0.28, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 10 };
  return { shadowColor: color.shadow, ...config };
}

/** Append an alpha channel to a #RRGGBB colour. */
export function alpha(hex, opacity) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return hex + Math.round(Math.max(0, Math.min(1, opacity)) * 255).toString(16).padStart(2, '0');
}
