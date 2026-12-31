import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const babel = { configFile: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] };
const source = new URL('../src/', import.meta.url);
const read = path => readFileSync(new URL(path, source), 'utf8');

/** What a playlist dialog is drawn as in a system, for each thing it is asked for. */
function shownIn(os, dialog, window = { width: 400, height: 860 }) {
  const states = [];
  const elements = { GlassSheet: 'GlassSheet', GlassDialog: 'GlassDialog', SheetHead: 'SheetHead', SheetScroll: 'SheetScroll' };
  const modules = {
    react: { createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }), Fragment: 'Fragment', useState: initial => { states.push(initial); return [initial, () => {}]; },
      useRef: value => ({ current: value }), useEffect() {}, useMemo: make => make() },
    'react-native': { Platform: { OS: os }, StyleSheet: { create: value => value }, useWindowDimensions: () => window },
    '../components/GlassSheet.js': { ...elements, useSheetEnd: () => 20 },
    '../components/GlassDialog.js': { ...elements, useLingering: asked => ({ what: asked, open: Boolean(asked), id: 1, gone() {} }) },
    '../theme/tokens.js': { artworkRadius: () => 8 }, './coverDesign.js': { coverFonts: [] }, '../theme/playlistLetters.js': { appLetters: 'app' },
  };
  const exports = {};
  runInNewContext(transformSync(read('library/PlaylistDialog.js'), babel).code, { exports, require: id => modules[id] ?? {} });
  return exports.PlaylistDialog({ dialog, onClose() {} });
}

test('a phone has one kind of sheet, of glass and drawn in the page, and a window a dialog of glass', () => {
  for (const os of ['ios', 'android']) {
    // The list of playlists that a song is added to was the sheet of the system on iPhone, which is opaque.
    for (const [kind, tall] of [['add', true], ['create', true], ['edit', true], ['cover', true], ['details', false], ['import', false], ['folder-create', false]]) {
      const sheet = shownIn(os, { kind });
      assert.equal(sheet.type, 'GlassSheet', `${kind} on ${os}`);
      assert.equal(sheet.props.tall, tall, kind);
      assert.equal(sheet.props.open, true);
    }
  }
  const form = shownIn('web', { kind: 'details' }, { width: 1400, height: 900 });
  const list = shownIn('web', { kind: 'add' }, { width: 1400, height: 900 });
  assert.deepEqual([form.type, list.type], ['GlassDialog', 'GlassDialog']);
  assert.ok(form.props.style.width < list.props.style.width);
  assert.equal(form.props.style.height, undefined);
  assert.ok(list.props.style.height <= 900 - 72);
  assert.equal(shownIn('ios', null), null);
});

test('only what covers everything is a window of the system: the glass of the rest has the page to show', () => {
  const files = readdirSync(source, { recursive: true }).map(name => String(name).replaceAll('\\', '/')).filter(name => /\.jsx?$/.test(name));
  assert.deepEqual(files.filter(name => /<Modal\b/.test(read(name))).sort(), ['components/GlassDialog.js', 'playback/PlayerModal.js', 'screens/ListeningRecap.js', 'screens/ListeningRecap.web.js']);
  for (const name of files) assert.doesNotMatch(read(name), /presentationStyle=/, name);
});

test('a row or a field on glass is a veil, and keeps its solid colour on a page and where surfaces are solid', () => {
  const code = transformSync(read('components/LiquidGlass.jsx'), babel).code;
  const well = (os, { inside = true, solidSurfaces = false } = {}) => {
    const exports = {};
    const values = new Map();
    runInNewContext(code, { exports, require: id => ({
      react: { createContext: initial => ({ initial }), use: context => (values.has(context) ? values.get(context) : context.initial), useMemo: make => make(), createElement() {} },
      'react-native': { Platform: { OS: os }, StyleSheet: { create: value => value, absoluteFill: {} } },
      'expo-glass-effect': { isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false },
      'react-native-reanimated': { default: { createAnimatedComponent: type => type }, __esModule: true },
      './androidGlass.js': { glassLevel: 0 }, './windowGlass.js': {}, './glide.js': {},
      '../theme/context.js': { useFolioTheme: () => ({ solidSurfaces, color: { listFill: 'veil' } }) },
      '../theme/tokens.js': { durations: {}, motion: {}, corner: {}, blur: {}, optics: {}, throughGlass: {}, alpha() {} },
    })[id] ?? {} });
    values.set(exports.InsideGlassContext, inside);
    return exports.useWell()?.backgroundColor ?? null;
  };
  for (const os of ['ios', 'android', 'web']) {
    assert.equal(well(os), 'veil', os);
    assert.equal(well(os, { inside: false }), null, os);
    assert.equal(well(os, { solidSurfaces: true }), null, os);
  }
});
