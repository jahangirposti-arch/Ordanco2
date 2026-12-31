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
  faint: '#aaa', glassSurface: '#1d1d1df0', glassStroke: '#ffffff24', glassDense: '#19171680',
  listFill: '#ffffff0f', paper: '#111', glassTint: '#123', glassRim: '#eee', glassShadow: '0 1px 2px #000',
};
const optics = Object.fromEntries(['floating', 'regular', 'clear', 'dialog', 'drop'].map((name, index) => [name, { blur: index, veil: index / 10, shine: 1 }]));

/**
 * Load the glass engine for a platform. `api` and `available` are what expo-glass-effect reports (both true on iOS 26).
 * `level` is what the glass module of Android reports (2 on Android 13, 1 on 12, 0 before), `target` what the context says is behind
 * the glass and `inside` whether the tree is already within glass.
 */
function load(os, { api = false, available = false, level = 0, theme = {}, target = null, inside = false, throws = false } = {}) {
  const exports = {};
  const contexts = [];
  const values = new Map();
  const folio = { scheme: 'dark', color: palette, styles: { disabled: { opacity: .38 }, pressed: { opacity: .62 } }, ...theme };
  const modules = {
    react: {
      createContext: initial => { const context = { initial, Provider: 'Provider' + contexts.length }; contexts.push(context); return context; },
      use: context => values.has(context) ? values.get(context) : context.initial,
      createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.length > 1 ? children : children[0] }),
      Fragment: 'Fragment', useId: () => 'page', useMemo: make => make(),
    },
    'react-native': { Platform: { OS: os }, View: 'View', Pressable: 'Pressable', processColor: value => value,
      StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' }, hairlineWidth: .5 } },
    'expo-glass-effect': {
      isGlassEffectAPIAvailable: () => { if (throws) throw new Error('no module'); return api; },
      isLiquidGlassAvailable: () => available, GlassView: 'GlassView', GlassContainer: 'GlassContainer',
    },
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    'react-native-reanimated': { default: { View: 'View', createAnimatedComponent: type => 'Animated' + type }, __esModule: true, useAnimatedStyle: make => make(), useAnimatedProps: make => make() },
    './androidGlass.js': { glassLevel: level, GlassStage: level ? 'GlassStage' : null, GlassPane: level ? 'GlassPane' : null, GlassMist: level ? 'GlassMist' : null },
    './glide.js': { glide: {}, glideTime: 420 },
    './windowGlass.js': { WindowGlass: os === 'web' ? 'WindowGlass' : null },
    '../theme/context.js': { useFolioTheme: () => folio },
    '../theme/tokens.js': { blur: { mist: 16 }, corner: { round: 999 }, durations: { press: 120 }, motion: { cssEaseOut: 'ease-out' }, alpha: (color, part) => color + '/' + part, optics,
      throughGlass: { night: { hold: .2, limit: .4 }, day: { hold: .1, limit: .3 } } },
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

const page = { name: 'page', stages: ['page'] };

test('Android shows the page through its own glass where it can be drawn again, and else a translucent surface', () => {
  const live = load('android', { level: 2, target: page }).GlassFill({ variant: 'clear', radius: 30 });
  assert.equal(live.type, 'GlassPane');
  assert.equal(live.props.pointerEvents, 'none');
  assert.equal(live.props.radius, 30);
  assert.deepEqual([...live.props.stages], ['page']);
  assert.equal(live.props.look.blur, optics.clear.blur);
  assert.equal(live.props.look.tint, palette.glassTint + '/' + optics.clear.veil);
  // Before Android 12 there is no such glass, and without a page behind there is nothing to show through it.
  for (const options of [{ level: 0, target: page }, { level: 2 }, { level: 2, target: { stages: [] } }]) {
    const flat = load('android', options).GlassFill({});
    assert.equal(flat.type, 'View');
    assert.equal(styleOf(flat).backgroundColor, palette.glassSurface);
  }
  // The main action of a page is its colour, whatever is behind.
  const action = load('android', { level: 2, target: page }).GlassFill({ role: 'tinted', tintColor: '#0a0' });
  assert.equal(action.type, 'View');
  assert.equal(styleOf(action).backgroundColor, '#0a0');
});

test('the glass of Android is light by day and dark by night, and what floats over the pages passes from one to the other', () => {
  const look = (theme, props) => load('android', { level: 2, target: page, theme }).GlassFill(props).props.look;
  const night = look({}, { role: 'floating' });
  const day = look({ scheme: 'light' }, { role: 'floating' });
  assert.equal(night.day, false);
  assert.equal(day.day, true);
  assert.notEqual(night.limit, day.limit);
  assert.equal(night.glide, 420);
  assert.equal(night.blur, optics.floating.blur);
  assert.equal(look({}, {}).glide, 0);
  assert.equal(look({}, { role: 'dialog' }).blur, optics.dialog.blur);
});

test('Windows sees the page through the same lens as Android, by day and by night', () => {
  const fill = (props, theme = {}) => load('web', { theme }).GlassFill({ radius: 12, ...props });
  const menu = fill({ role: 'dialog' });
  assert.equal(menu.type, 'WindowGlass');
  assert.equal(menu.props.look.blur, optics.dialog.blur);
  assert.equal(menu.props.look.veil, undefined);
  assert.equal(menu.props.tint, palette.glassTint + '/' + optics.dialog.veil);
  assert.equal(menu.props.rim, palette.glassRim);
  assert.equal(menu.props.look.day, false);
  assert.equal(fill({}, { scheme: 'light' }).props.look.day, true);
  assert.notEqual(fill({}, { scheme: 'light' }).props.look.limit, menu.props.look.limit);
  assert.equal(fill({ role: 'floating' }).props.gliding, true);
  // What appears over the page fades by itself, and its shadow with it.
  const shown = { get: () => 0 };
  assert.equal(fill({ role: 'dialog', shown }).props.shown, shown);
  assert.equal(fill({ role: 'dialog', shown }).props.shadow, palette.glassShadow);
  assert.equal(menu.props.shadow, undefined);
  // The main action of a page is its colour, and asking for less transparency goes before any glass.
  assert.equal(styleOf(fill({ role: 'tinted', tintColor: '#0a0' })).backgroundColor, '#0a0');
  assert.equal(styleOf(fill({}, { solidSurfaces: true })).backgroundColor, palette.wash);
});

test('glass that looks at the screen by itself is told apart: nothing that holds it may fade', () => {
  const sees = (os, options) => load(os, options).useSeeingGlass();
  assert.equal(sees('ios', { api: true, available: true }), true);
  assert.equal(sees('web', {}), true);
  for (const [os, options] of [['ios', {}], ['android', { level: 2, target: page }], ['android', {}], ['web', { theme: { solidSurfaces: true } }], ['web', { inside: true }]]) assert.equal(sees(os, options), false);
});

test('each role is one material, and floating chrome is all but opaque where nothing can be blurred', () => {
  const roles = load('android').glassRoles;
  assert.deepEqual(Object.keys(roles), ['regular', 'clear', 'tinted', 'floating', 'dialog']);
  for (const [os, options] of [['android', {}], ['ios', {}]]) {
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
  for (const [os, flags] of [['ios', { api: true, available: true }], ['ios', {}], ['android', { level: 2, target: page }]]) {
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
  assert.equal(load('android', { level: 2 }).GlassGroup({ children: 'controls' }).type, 'View');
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
  assert.ok(!styleOf(content).transform && !styleOf(content).transitionProperty);
  const older = load('ios').GlassPressable({ radius: 22, children: 'icon' });
  const drawn = (control, pressed) => styleOf(control.children({ pressed }).children[1]);
  assert.equal(drawn(older, true).opacity, .62);
  // Elsewhere it gives a little, and comes back from wherever it was: a transition, never a keyframe.
  assert.equal(drawn(older, true).transform[0].scale, .94);
  assert.equal(drawn(older, false).transform[0].scale, 1);
  assert.equal(drawn(older, true).transitionProperty.join(), 'opacity,transform');
  const calm = load('android', { theme: { reduceMotion: true } }).GlassPressable({ radius: 22, children: 'icon' });
  assert.equal(drawn(calm, true).transform[0].scale, 1);
  assert.equal(drawn(calm, true).opacity, .62);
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

test('what floats on Android and on Windows casts a shadow, which the glass itself never shows', () => {
  const card = (role, options) => styleOf(load('android', { level: 2, target: page, ...options }).GlassSurface({ role, children: 'tabs' }));
  assert.equal(styleOf(load('web').GlassSurface({ role: 'floating', children: 'tabs' })).boxShadow, palette.glassShadow);
  assert.equal(card('floating').boxShadow, palette.glassShadow);
  assert.equal(card('regular').boxShadow, undefined);
  assert.equal(card('floating', { theme: { solidSurfaces: true } }).boxShadow, undefined);
  assert.equal(styleOf(load('ios', { api: true, available: true }).GlassSurface({ role: 'floating', children: 'tabs' })).boxShadow, undefined);
});

test('a content is kept for the glass over it only where Android draws it again, and glass inside of it never shows it', () => {
  const kept = load('android', { level: 2, target: { stages: ['window', 'page'] } }).GlassTarget({ target: page, style: {}, children: 'content' });
  assert.equal(kept.type, 'GlassStage');
  assert.equal(kept.props.name, 'page');
  assert.deepEqual([...kept.children.props.value.stages], ['window']);
  assert.equal(load('android', { level: 2 }).GlassTarget({ target: page, children: 'content' }).children.props.value, null);
  for (const [os, options] of [['android', { level: 0 }], ['ios', {}], ['web', {}]]) {
    const plain = load(os, options).GlassTarget({ target: page, style: {}, through: true, children: 'content' });
    assert.equal(plain.type, 'View');
    assert.equal(plain.props.pointerEvents, 'box-none');
  }
});

test('glass that floats over several contents shows them all, the nearest one last', () => {
  const { seenThrough, useGlassTarget } = load('android', { level: 2 });
  assert.deepEqual([...seenThrough(page, null, { stages: ['dock'] }).stages], ['page', 'dock']);
  assert.deepEqual([...seenThrough(null).stages], []);
  assert.deepEqual([...useGlassTarget().stages], ['page']);
});

test('the lens over the open tab shows the bar itself on Android, as much as it is raised', () => {
  const rounded = { get: () => 24 };
  const lift = { get: () => .5 };
  const [drop, , rim] = load('android', { level: 2, target: { stages: ['page', 'dock'] } }).CrystalLens({ radius: 24, rounded, lift }).children;
  const lens = drop.type(drop.props);
  assert.equal(lens.type, 'AnimatedGlassPane');
  assert.deepEqual([...lens.props.stages], ['page', 'dock']);
  assert.equal(lens.props.animatedProps.lift, .5);
  assert.equal(lens.props.look.limit, 1);
  assert.equal(styleOf(rim).opacity, .5);
  // Where the bar cannot be shown it is only drawn over it.
  assert.equal(load('android').CrystalLens({ radius: 24, rounded, lift }).children[0], null);
});

test('at the edge of the screen the page goes out of focus on Android, and only into its colour where it cannot be shown', () => {
  const mist = load('android', { level: 2, target: page }).EdgeMist({ foot: true, strength: .7 });
  assert.equal(mist.type, 'GlassMist');
  assert.equal(mist.props.look.foot, true);
  assert.equal(mist.props.look.tint, palette.paper + '/0.7');
  for (const options of [{}, { level: 2, target: page, theme: { solidSurfaces: true } }]) assert.equal(load('android', options).EdgeMist({ foot: true }).type, 'LinearGradient');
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
    '../theme/appearance.js': { useNativeGlass: () => true, useWell: () => null, useFolioTheme: () => ({ color, styles: {} }),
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
