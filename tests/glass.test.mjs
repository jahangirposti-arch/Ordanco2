import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const babel = { configFile: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] };
const compile = path => transformSync(readFileSync(new URL(path, import.meta.url), 'utf8'), babel).code;
const glassCode = compile('../src/components/LiquidGlass.jsx');

const palette = {
  wash: '#222', elevated: '#fff', glass: '#333', lineStrong: '#444', glassEdge: '#555', glassHighlight: '#666', glassVeil: '#7778',
  glassClearVeil: '#0003', faint: '#aaa', glassSurface: '#1d1d1df0', glassStroke: '#ffffff24', glassDense: '#19171680',
  listFill: '#ffffff0f',
};

/**
 * Load the glass engine for a platform. `api` and `available` are what expo-glass-effect reports (both true on iOS 26).
 * `target` is the Android blur target the context provides; `inside` whether the tree is already within glass.
 */
function load(os, { api = false, available = false, version, theme = {}, target = null, inside = false, throws = false } = {}) {
  const exports = {};
  const contexts = [];
  const values = new Map();
  const folio = { scheme: 'dark', color: palette, styles: { disabled: { opacity: .38 }, pressed: { opacity: .62 } }, ...theme };
  const modules = {
    react: {
      createContext: initial => { const context = { initial, Provider: 'Provider' + contexts.length }; contexts.push(context); return context; },
      use: context => values.has(context) ? values.get(context) : context.initial,
      createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.length > 1 ? children : children[0] }),
      Fragment: 'Fragment',
    },
    'react-native': { Platform: { OS: os, Version: version }, View: 'View', Pressable: 'Pressable',
      StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' }, hairlineWidth: .5 } },
    'expo-glass-effect': {
      isGlassEffectAPIAvailable: () => { if (throws) throw new Error('no module'); return api; },
      isLiquidGlassAvailable: () => available, GlassView: 'GlassView', GlassContainer: 'GlassContainer',
    },
    'expo-blur': { BlurView: 'BlurView', BlurTargetView: 'BlurTargetView' },
    'react-native-reanimated': { default: { View: 'View', createAnimatedComponent: type => 'Animated' + type }, __esModule: true, useAnimatedStyle: make => make() },
    './glide.js': { glide: {} },
    '../theme/context.js': { useFolioTheme: () => folio },
    '../theme/tokens.js': { blur: { clear: 32, chrome: 60, sheet: 80 } },
  };
  runInNewContext(glassCode, { exports, require: id => modules[id] });
  values.set(exports.GlassTargetContext, target);
  values.set(exports.InsideGlassContext, inside);
  return exports;
}

const styleOf = element => Object.assign({}, ...[element.props.style].flat(3).filter(Boolean));
const render = element => typeof element?.type === 'function' ? render(element.type({ ...element.props, children: element.children })) : element;

test('detection happens once, inside try/catch, and only iOS 26 with the glass API counts as native', () => {
  assert.equal(load('ios', { api: true, available: true }).NATIVE_GLASS, true);
  assert.equal(load('ios', { api: true, available: false }).NATIVE_GLASS, false);
  assert.equal(load('ios', { api: false, available: true }).NATIVE_GLASS, false);
  assert.equal(load('android', { api: true, available: true }).NATIVE_GLASS, false);
  assert.equal(load('ios', { throws: true, available: true }).NATIVE_GLASS, false);
});

test('iOS 26 draws only Apple\'s glass: a filling GlassView with no border, glow, shadow or gradient', () => {
  const glass = load('ios', { api: true, available: true });
  const still = glass.GlassFill({ radius: 30 });
  assert.equal(still.type, 'GlassView');
  assert.equal(still.props.pointerEvents, 'none');
  assert.equal(still.props.isInteractive, false);
  assert.equal(still.props.glassEffectStyle, 'regular');
  const style = styleOf(still);
  assert.equal(style.position, 'absolute');
  assert.equal(style.borderRadius, 30);
  assert.equal(style.overflow, 'hidden');
  for (const key of ['borderWidth', 'shadowOpacity', 'elevation', 'backgroundColor']) assert.equal(style[key], undefined);
  assert.equal(still.children, undefined);
  assert.equal(still.props.tintColor, undefined);
  const light = load('ios', { api: true, available: true, theme: { scheme: 'light' } }).GlassFill({});
  assert.equal(light.props.colorScheme, 'light');
  assert.equal(light.props.tintColor, undefined);

  const touched = glass.GlassFill({ radius: 22, interactive: true, variant: 'clear' });
  assert.equal(touched.props.pointerEvents, 'auto');
  assert.equal(touched.props.isInteractive, true);
  assert.equal(touched.props.glassEffectStyle, 'clear');
  // Dialogs with paragraphs get a denser tint and never the clear variant.
  const dense = glass.GlassFill({ variant: 'clear', dense: true });
  assert.equal(dense.props.glassEffectStyle, 'regular');
  assert.equal(dense.props.tintColor, palette.glassDense);
});

test('glass that changes size keeps its ends round, whatever its height', () => {
  const moving = load('ios', { api: true, available: true }).GlassFill({ radius: 30, rounded: { get: () => 25 } });
  const drawn = moving.type(moving.props);
  assert.equal(drawn.type, 'AnimatedGlassView');
  assert.equal(styleOf(drawn).borderRadius, 25);
  // Elsewhere the ends are never rounder than the surface is tall, and nothing has to follow.
  assert.notEqual(load('android').GlassFill({ radius: 30, rounded: { get: () => 25 } }).type, moving.type);
});

test('before iOS 26 the glass is a smooth semi-opaque surface with a 1 pt border, never a blur', () => {
  const fill = load('ios', { api: true, available: false }).GlassFill({ radius: 22, interactive: true });
  assert.equal(fill.type, 'View');
  assert.equal(fill.props.pointerEvents, 'none');
  const style = styleOf(fill);
  assert.equal(style.backgroundColor, palette.glassSurface);
  assert.equal(style.borderWidth, 1);
  assert.equal(style.borderColor, palette.glassStroke);
  assert.equal(fill.children, undefined);
});

test('Android blurs the content behind on 12+ and falls back to a translucent surface', () => {
  const target = { current: null };
  const live = load('android', { version: 33, target }).GlassFill({ variant: 'clear' });
  const [blur, veil] = live.children;
  assert.equal(blur.type, 'BlurView');
  assert.equal(blur.props.blurTarget, target);
  assert.equal(blur.props.intensity, 32);
  assert.equal(styleOf(veil).backgroundColor, palette.glassClearVeil);
  for (const options of [{ version: 30, target }, { version: 34, target: null }]) {
    const flat = load('android', options).GlassFill({});
    assert.equal(flat.type, 'View');
    assert.equal(styleOf(flat).backgroundColor, palette.glassSurface);
  }
});

test('each role is one material, and floating chrome is all but opaque where nothing can be blurred', () => {
  const roles = load('android').glassRoles;
  assert.deepEqual(Object.keys(roles), ['regular', 'clear', 'tinted', 'floating', 'dialog']);
  for (const [os, options] of [['android', { version: 30 }], ['ios', {}]]) {
    const { GlassFill } = load(os, options);
    assert.equal(styleOf(GlassFill({ role: 'floating' })).backgroundColor, palette.glass);
    assert.equal(styleOf(GlassFill({ role: 'regular' })).backgroundColor, palette.glassSurface);
  }
  const native = load('ios', { api: true, available: true });
  assert.equal(native.GlassFill({ role: 'floating' }).props.glassEffectStyle, 'regular');
  assert.equal(native.GlassFill({ role: 'floating' }).props.tintColor, undefined);
  assert.equal(native.GlassFill({ role: 'clear' }).props.glassEffectStyle, 'clear');
  assert.equal(native.GlassFill({ role: 'dialog' }).props.tintColor, palette.glassDense);
  // Accessibility comes before any role.
  const solid = load('ios', { api: true, available: true, theme: { solidSurfaces: true } });
  assert.equal(styleOf(solid.GlassFill({ role: 'floating' })).backgroundColor, palette.wash);
});

test('over a dark page the dock is dark by day too, though native glass takes the light of the window', () => {
  const fill = (scheme, appScheme, props) => load('ios', { api: true, available: true, theme: { scheme, appScheme } }).GlassFill(props).props;
  const byDay = fill('dark', 'light', { role: 'floating' });
  assert.equal(byDay.colorScheme, 'dark');
  assert.equal(byDay.tintColor, palette.glassVeil);
  assert.equal(fill('dark', 'dark', { role: 'floating' }).tintColor, undefined);
  assert.equal(fill('light', 'light', { role: 'floating' }).tintColor, undefined);
  // The controls of the page keep the clean material, and a dialog its own tint.
  assert.equal(fill('dark', 'light', {}).tintColor, undefined);
  assert.equal(fill('dark', 'light', { role: 'dialog' }).tintColor, palette.glassDense);
});

test('Reduce Transparency and Increase Contrast give an opaque surface on every platform', () => {
  for (const [os, flags] of [['ios', { api: true, available: true }], ['ios', {}], ['android', { version: 33, target: { current: null } }]]) {
    const fill = load(os, { ...flags, theme: { solidSurfaces: true } }).GlassFill({ interactive: true });
    assert.equal(fill.type, 'View');
    assert.equal(styleOf(fill).backgroundColor, palette.wash);
    assert.equal(styleOf(fill).borderColor, palette.lineStrong);
  }
  const contrast = load('ios', { api: true, available: true, theme: { solidSurfaces: true, highContrast: true } }).GlassFill({});
  assert.equal(styleOf(contrast).borderColor, palette.faint);
  const light = load('ios', { theme: { solidSurfaces: true, scheme: 'light' } }).GlassFill({});
  assert.equal(styleOf(light).backgroundColor, palette.elevated);
});

test('glass never samples glass: inside a glass surface the fill is a dense ListFill', () => {
  const glass = load('ios', { api: true, available: true, inside: true });
  const fill = render(glass.GlassFill({ interactive: true }));
  assert.equal(fill.type, 'View');
  assert.equal(styleOf(fill).backgroundColor, palette.listFill);
  assert.equal(glass.useNativeGlass(), false);
});

test('adjacent glass shares one GlassContainer on iOS 26 and is a plain view elsewhere', () => {
  const native = load('ios', { api: true, available: true }).GlassGroup({ spacing: 8, children: 'controls' });
  assert.equal(native.type, 'GlassContainer');
  assert.equal(native.props.spacing, 8);
  assert.equal(load('ios').GlassGroup({ children: 'controls' }).type, 'View');
  assert.equal(load('android', { version: 33 }).GlassGroup({ children: 'controls' }).type, 'View');
});

test('a glass control is a Pressable whose first child is interactive glass and whose content ignores touches', () => {
  const glass = load('ios', { api: true, available: true });
  const control = glass.GlassPressable({ radius: 22, accessibilityLabel: 'Ajustes', onPress() {}, children: 'icon' });
  assert.equal(control.type, 'Pressable');
  assert.equal(control.props.accessibilityLabel, 'Ajustes');
  const [fill, content] = control.children({ pressed: true }).children;
  assert.equal(fill.type, glass.GlassFill);
  assert.equal(fill.props.interactive, true);
  assert.equal(content.props.pointerEvents, 'none');
  // Native glass answers the press itself: nothing above it scales or fades.
  assert.ok(!styleOf(content).opacity);
  const older = load('ios').GlassPressable({ radius: 22, children: 'icon' });
  assert.equal(styleOf(older.children({ pressed: true }).children[1]).opacity, .62);
  const disabled = glass.GlassPressable({ radius: 22, disabled: true, children: 'icon' }).children({ pressed: false }).children;
  assert.equal(disabled[0].props.interactive, false);
  assert.equal(styleOf(disabled[1]).opacity, .38);
});

test('a glass card puts the fill first and marks its content as inside glass', () => {
  const glass = load('ios', { api: true, available: true });
  const card = glass.GlassSurface({ radius: 34, prominent: true, children: 'rows' });
  const [fill, content] = card.children;
  assert.equal(fill.type, glass.GlassFill);
  assert.equal(fill.props.dense, true);
  assert.equal(fill.props.interactive, false);
  assert.equal(content.type, glass.InsideGlassContext.Provider);
  assert.equal(content.props.value, true);
  assert.equal(styleOf(card).overflow, 'hidden');
});

test('the blur target is a native target view only where Android samples it', () => {
  const android = load('android', { version: 33 });
  const element = android.GlassTarget({ targetRef: { current: null }, style: {}, children: 'content' });
  assert.equal(element.type, 'BlurTargetView');
  assert.equal(element.children.props.value, null);
  assert.equal(load('android', { version: 29 }).GlassTarget({ style: {}, children: 'content' }).type, 'View');
  assert.equal(load('ios').GlassTarget({ style: {}, children: 'content' }).type, 'View');
});

test('the app\'s own tab bar is plain glass material, with no light effects or shadow', () => {
  const exports = {};
  const modules = {
    react: { createElement: (type, props, ...children) => ({ type, props, children }) },
    'react-native': { Platform: { OS: 'android' }, View: 'View' },
    '../theme/appearance.js': { GlassSurface: 'GlassSurface', useFolioTheme: () => ({ color: palette, highContrast: false }) },
  };
  runInNewContext(compile('../src/app/DockSurface.js'), { exports, require: id => modules[id] });
  const dock = exports.DockSurface({ children: ['tabs'], radius: 31 });
  assert.equal(dock.props.accessibilityRole, 'tablist');
  assert.equal(dock.children[0].type, 'GlassSurface');
  assert.equal(dock.children.length, 1);
  assert.equal(styleOf(dock).shadowOpacity, undefined);
});

test('every page of the settings opens from the first one, and choices, switches and icons take the logo accent', () => {
  const visits = [];
  const changes = [];
  const color = { accent: '#0D3030', accentSoft: '#0D303017', onAccent: '#FFFFFF' };
  const modules = {
    react: { createElement: (type, props, ...children) => ({ type, props, children }), useState: initial => [initial, () => {}], useEffect() {} },
    'react-native': { View: 'View', Switch: 'Switch', StyleSheet: { create: obj => obj }, Platform: { OS: 'ios' } },
    '@expo/vector-icons/Feather': 'Icon',
    '../../app.json': { expo: { version: '1' } },
    '../library/listeningLibrary.js': { isPrivateSession: () => false, updatePreferences: (library, patch) => { changes.push(patch); return library; } },
    '../theme/tokens.js': { brand: {}, corner: { lg: 16 }, spacing: { xs: 4 }, fonts: {}, touch: { min: 44 }, keyRadius: size => size / 2, buttonSize: { action: 48, chip: 36 }, songRow: { height: 64, cover: 48, ranked: 44 } },
    '../theme/appearance.js': { useNativeGlass: () => true, useOnGlass: () => false, useFolioTheme: () => ({ color, styles: {} }),
      GlassGroup: 'GlassGroup', GlassPressable: 'GlassPressable' },
    '../theme/useLayout.js': { useLayout: () => ({ wide: false, onTable: false }) },
    '../components/motion.js': { useClock: () => 0, PressableScale: 'PressableScale' },
  };
  const evaluate = path => {
    const exports = {};
    runInNewContext(compile(path), { exports, require: id => modules[id] ?? {} });
    return exports;
  };
  const controls = evaluate('../src/components/Controls.js');
  modules['../components/Controls.js'] = controls;
  const { SettingsScreen, settingsPages } = evaluate('../src/screens/SettingsScreen.js');
  const screen = SettingsScreen({ imports: [], library: { profile: {}, preferences: { theme: 'light', audioQuality: 'best', autoplay: false } }, setLibrary: change => change({}),
    nav: { openSettings: section => visits.push(section) } });
  /** Every element under one, whatever holds it. */
  const all = element => (Array.isArray(element) ? element.flatMap(all) : element?.props !== undefined ? [element, ...all(element.children)] : []);
  const [header, { children: [home] }] = screen.children;
  const parts = [...all(header), ...all(home.type(home.props))];
  parts.filter(part => part.type === 'PressableScale' || (part.type === controls.SettingRow && part.props.onPress)).forEach(part => part.props.onPress());
  // The ones of the computer only open in the program for Windows.
  assert.deepEqual([...visits].sort(), Object.keys(settingsPages).filter(page => page !== 'windows' && page !== 'desk').sort());
  const rows = parts.filter(part => part.type === controls.SettingRow);
  rows.filter(row => row.props.onPress).forEach(row => assert.equal(controls.SettingRow(row.props).children[0].children[0].props.color, color.accent));
  rows.filter(row => row.props.onToggle).slice(0, 2).forEach(row => row.props.onToggle(!row.props.toggle));
  assert.deepEqual(changes.map(change => ({ ...change })), [{ audioQuality: 'light' }, { autoplay: true }]);

  const toggle = controls.SettingRow({ label: 'Sesión privada', toggle: true }).children[0].children.at(-1);
  assert.equal(toggle.type, 'Switch');
  assert.equal(toggle.props.trackColor.true, color.accent);
  assert.equal(toggle.props.thumbColor, color.onAccent);
  const check = controls.SettingRow({ label: 'Claro', selected: true }).children[0].children.at(-1);
  assert.equal(check.props.name, 'check');
  assert.equal(check.props.color, color.accent);
});
