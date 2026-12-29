import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { artistFaces } from '../src/theme/artistFaces.js';
import { textWidth } from '../src/theme/artistLetters.js';
import { coverFontGroups, coverFonts, coverIconLabels, coverIcons, coverLayouts, coverPalettes, coverVariants, defaultDesign, fontsOf, paletteColors, validDesign } from '../src/library/coverDesign.js';
import { auraLights, blend, dotRows, posterLines, rolls, shapeTiles, tileShapes, titleSize, waveBars } from '../src/library/coverShapes.js';

const nativeModules = {
  'react-native': "export const Platform = { OS: 'ios' };",
  'react-native-reanimated': "export const Easing = { linear: x => x, bezier: () => x => x }; export const cubicBezier = () => '';",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return Object.hasOwn(nativeModules, specifier) ? { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true } : next(specifier, context);
  },
});
const { contrast } = await import('../src/theme/coverTone.js');
const { faceStyle } = await import('../src/library/coverFaces.js');
hooks.deregister();

const source = readFileSync(new URL('../src/library/CoverArt.js', import.meta.url), 'utf8');

test('every icon of a cover has a name to be read aloud', () => {
  assert.ok(coverIcons.includes(null));
  for (const icon of coverIcons.filter(Boolean)) assert.ok(coverIconLabels[icon], icon);
});

test('playlist cover designs start from the playlist and keep only known choices', () => {
  const list = { title: 'Gimnasio' };
  const { variant, ...rest } = defaultDesign(list, true);
  assert.deepEqual(rest, { layout: 'collage', palette: 'auto', icon: null, font: 'display', title: 'Gimnasio', subtitle: '', photo: null });
  assert.ok(Number.isInteger(variant) && variant >= 0 && variant < coverVariants);
  const plain = defaultDesign(list, false);
  assert.equal(plain.layout, 'gradient');
  assert.deepEqual(plain, defaultDesign({ title: 'Gimnasio' }, false), 'the same name gives the same cover');
  assert.ok(coverPalettes.some(palette => palette.id === plain.palette && palette.colors));
  const cleaned = validDesign({ layout: 'spiral', palette: 'ocean', icon: 'not-an-icon', font: 'mono', title: 'x'.repeat(80), variant: -3, photo: 7 }, list, false);
  assert.deepEqual(cleaned, { ...plain, palette: 'ocean', font: 'mono', title: 'x'.repeat(40) });
  // One made before there were drawings to choose from is still good.
  const old = { layout: 'blocks', palette: 'lime', icon: 'moon', font: 'bold', title: 'Siesta', subtitle: 'Verano' };
  assert.deepEqual(validDesign(old, list, true), { ...old, variant, photo: null });
  assert.equal(validDesign({ variant: 12, photo: 'song-1' }, list, true).photo, 'song-1');
});

test('each style of cover is there to be chosen once, and can be drawn', () => {
  const ids = coverLayouts.map(layout => layout.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(coverLayouts.map(layout => layout.label)).size, ids.length);
  const drawn = source.slice(source.indexOf('const layouts = {'));
  for (const id of ids) assert.match(drawn, new RegExp(`^  ${id}: [A-Z]\\w+,\\r?$`, 'm'), id);
  const needSongs = source.match(/const fromSongs = \[(.*)\];/)[1].match(/\w+/g);
  assert.deepEqual(needSongs, coverLayouts.filter(layout => layout.songs).map(layout => layout.id), 'without songs these are never drawn');
});

test('the words of a cover read on every palette', () => {
  for (const { id, colors, text } of coverPalettes.filter(palette => palette.colors)) {
    const [first, second] = colors;
    assert.ok(contrast(text, second) >= 4.5, `${id}: the words stand on its second colour`);
    // Where the title of the plain gradient starts, seven tenths of the way down it.
    assert.ok(contrast(text, blend(first, second, .7)) >= 3, `${id}: over the gradient`);
    assert.ok(contrast(first, second) >= 1.5, `${id}: what is drawn can be told from the ground`);
  }
  assert.deepEqual(paletteColors('ocean', null), { colors: ['#0EA5E9', '#1E3A8A'], text: '#FFFFFF' });
  assert.deepEqual(paletteColors('auto', { accent: '#112233', paper: '#000000', ink: '#FFFFFF' }), { colors: ['#112233', '#000000'], text: '#FFFFFF' });
  assert.equal(paletteColors('auto', null).text, '#FFFFFF', 'without covers yet, auto falls back to a fixed palette');
});

test('every type face is a different one, and Android offers only those it can draw', () => {
  const drawn = coverFonts.map(({ id }) => { const { fontSize: _size, lineHeight: _line, ...face } = faceStyle(id, 100); return JSON.stringify(face); });
  assert.equal(new Set(drawn).size, coverFonts.length);
  assert.ok(coverFonts.length >= 20);
  assert.deepEqual(fontsOf('ios'), coverFonts);
  const android = fontsOf('android').map(font => font.id);
  assert.ok(android.includes('display') && android.includes('script') && !android.includes('magazine'));
  assert.equal(new Set(coverFonts.map(font => font.label)).size, coverFonts.length);
  // One that is not known, as in a design from another version, is drawn bold.
  assert.deepEqual(faceStyle('nope', 100), faceStyle('bold', 100));
  assert.ok(faceStyle('bold', 100, true).lineHeight < faceStyle('bold', 100).lineHeight, 'the lines of a poster are closer');
});

test('the faces of the artists are there to be chosen too, each one in one kind, and their letters are not cut', () => {
  const groups = coverFontGroups.map(group => group.id);
  assert.ok(coverFonts.every(font => groups.includes(font.group)));
  assert.ok(groups.every(group => coverFonts.filter(font => font.group === group).length > 5));
  assert.equal(new Set(coverFonts.map(font => font.id)).size, coverFonts.length);
  assert.deepEqual(coverFonts.filter(font => font.group !== 'plain').map(font => font.id).sort(), Object.keys(artistFaces).sort());
  assert.equal(coverFonts.find(font => font.id === 'PressStart2P').label, 'Press Start 2P');
  for (const [id, { ascent, descent, up, down }] of Object.entries(artistFaces)) {
    for (const tight of [false, true]) {
      const { lineHeight, fontFamily } = faceStyle(id, 1, tight);
      const baseline = (lineHeight - ascent - descent) / 2 + ascent;
      assert.equal(fontFamily, 'Artist' + id);
      assert.ok(baseline - up > -.011 && lineHeight - baseline - down > -.011, `${id}: ${lineHeight}`);
      assert.ok(lineHeight < 2, `${id}: ${lineHeight}`);
    }
  }
});

test('a drawing is always the same for its number, another for the next one, and never leaves its place', () => {
  const roll = rolls(5);
  const again = rolls(5);
  for (let at = 0; at < 50; at++) {
    const value = roll();
    assert.ok(value >= 0 && value < 1);
    assert.equal(value, again());
  }
  for (const draw of [variant => waveBars(variant, 19), variant => dotRows(variant, 10, 7), variant => shapeTiles(variant, 6), auraLights]) {
    assert.deepEqual(draw(8), draw(8));
    assert.notDeepEqual(draw(8), draw(9));
  }
  for (let variant = 0; variant < coverVariants; variant++) {
    assert.ok(waveBars(variant, 19).every(height => height >= .1 && height <= 1));
    assert.ok(dotRows(variant, 10, 7).flat().every(dot => dot >= .15 && dot <= 1.0001));
    assert.ok(auraLights(variant).every(({ x, y, reach }) => x >= 0 && x <= 1 && y >= 0 && y <= 1 && reach >= .3 && reach <= .9));
    const tiles = shapeTiles(variant, 6);
    for (const [at, { shape, turn, ground, tone }] of tiles.entries()) {
      assert.ok(tileShapes.includes(shape) && turn >= 0 && turn < 4);
      assert.notEqual(ground, tone, 'a shape is never the colour of its tile');
      if (at) assert.notEqual(shape, tiles[at - 1].shape);
    }
  }
});

test('a colour is taken part of the way to another', () => {
  assert.equal(blend('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(blend('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(blend('#102030', '#304050', .5), '#203040');
});

test('a title is as big as its style asks, and smaller only where it would be cut', () => {
  assert.equal(titleSize('Calma', 'display', 84, 1, 12), 12);
  assert.ok(titleSize('Noches de estudio', 'mono', 88, 1, 11) < 11);
  assert.ok(titleSize('Noches de estudio', 'mono', 84, 2, 12) <= 12);
  for (const { id, letter } of coverFonts) {
    const long = 'x'.repeat(40);
    const size = titleSize(long, id, 84, 2, 12);
    assert.ok(size > 1.2 && size * (artistFaces[id] ? textWidth(artistFaces[id], long) : letter * 40) <= 84.001, `${id}: a word of forty letters goes in one line`);
  }
  assert.equal(titleSize('', 'bold', 84, 2, 12), 12);
});

test('the title of a poster fills up to four lines without cutting a word', () => {
  assert.deepEqual(posterLines('Noches de estudio'), ['Noches', 'de', 'estudio']);
  assert.deepEqual(posterLines('  Verano  '), ['Verano']);
  assert.deepEqual(posterLines(''), []);
  assert.deepEqual(posterLines(undefined), []);
  const long = 'Lo que suena en casa los domingos de sol';
  assert.ok(posterLines(long).length <= 4);
  assert.equal(posterLines(long).join(' '), long);
});
