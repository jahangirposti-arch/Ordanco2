import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { tabs } from '../src/app/tabList.js';

const { transformSync } = createRequire(import.meta.url)('@babel/core');
const compiled = name => transformSync(readFileSync(new URL(`../src/app/${name}.js`, import.meta.url), 'utf8'), {
  configFile: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
}).code;
const navigation = compiled('Navigation');
const tabLens = compiled('TabLens');

// A chainable stand-in for Gesture.Pan(): every configuration call returns the same gesture.
const gesture = new Proxy({}, { get: (target, name) => (name === 'then' ? undefined : () => gesture) });

function mount({ os = 'ios', rtl = false, side = false, reduceMotion = false, tab = 'profile' } = {}) {
  const routes = [];
  const styles = { tabCompact: { minHeight: 44 } };
  const modules = {
    react: { memo: component => component, useEffect() {}, useRef: current => ({ current }), useCallback: fn => fn, useMemo: make => make(),
      createElement: (type, props, ...children) => ({ type, props, children }) },
    'react-native': { Platform: { OS: os }, I18nManager: { isRTL: rtl }, Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: s => s } },
    'react-native-reanimated': { View: 'AnimatedView', useSharedValue: value => ({ get: () => value, set() {} }), useAnimatedStyle: read => read(), useDerivedValue: read => ({ get: read }),
      cancelAnimation() {}, withSpring: value => value, withTiming: value => value, withSequence: (...values) => values.at(-1) },
    'react-native-gesture-handler': { GestureDetector: 'GestureDetector', Gesture: { Pan: () => gesture } },
    'react-native-worklets': { scheduleOnRN() {} },
    '../theme/tokens.js': { springs: {}, durations: {}, spacing: {}, corner: {} },
    '../theme/appearance.js': { useFolioTheme: () => ({ styles, color: {}, reduceMotion }) },
    './tabList.js': { tabs },
  };
  const load = code => {
    const exports = {};
    runInNewContext(code, { exports, require: id => modules[id] ?? {} });
    return exports;
  };
  const { useTabLens: lensAt } = modules['./TabLens.js'] = load(tabLens);
  const exports = load(navigation);
  const place = exports.pillTabs.findIndex(item => item.id === tab);
  const lens = side ? undefined : lensAt(Math.max(0, place), place < 0);
  const rendered = exports.Navigation({ tab, compact: true, side, lens, onSelect: route => routes.push(route) });
  // With the lens shown, the bar sits inside the drag gesture that slides the lens between tabs.
  const bar = rendered.type === 'GestureDetector' ? rendered.children[0] : rendered;
  return { indicator: bar.children[0], buttons: bar.children[1], routes, dragged: rendered.type === 'GestureDetector', exports };
}

test('the dock pill starts at the selected tab before any native layout event, in both directions', () => {
  for (const rtl of [false, true]) {
    const { indicator } = mount({ rtl });
    const track = indicator.type(indicator.props);
    const pill = track.children[0];
    assert.equal(pill.props.style[1].width, `${100 / 3}%`);
    assert.equal(pill.props.style[2].opacity, 1);
    assert.equal(pill.props.style[2].transform[0].translateX, rtl ? '-200%' : '200%');
    // At rest the lens is neither swollen nor stretched.
    assert.equal(pill.props.style[2].transform[1].scaleX, 1);
    assert.equal(pill.props.style[2].transform[2].scaleY, 1);
  }
});

test('the lens can be dragged between tabs, except with reduced motion or in the sidebar', () => {
  assert.equal(mount().dragged, true);
  assert.equal(mount({ reduceMotion: true }).dragged, false);
  assert.equal(mount({ side: true }).dragged, false);
});

test('Buscar is a circle beside the pill, which has no lens while it is open', () => {
  const { indicator, buttons, exports, routes } = mount({ tab: 'search' });
  assert.equal(indicator.type(indicator.props).children[0].props.style[2].opacity, 0);
  assert.ok(buttons.every(button => !button.props.accessibilityState.selected));
  const circle = exports.SearchCircle({ selected: true, onSelect: id => routes.push(id) });
  const button = circle.type(circle.props);
  assert.equal(button.props.accessibilityRole, 'tab');
  assert.equal(button.props.accessibilityLabel, 'Buscar');
  assert.equal(button.props.accessibilityState.selected, true);
  button.props.onPress();
  assert.deepEqual(routes, ['search']);
});

test('the dock is only icons, the same on iOS and Android, with their names for who cannot tell them; the sidebar writes them', () => {
  const styleOf = button => Object.assign({}, ...button.props.style({ pressed: false }).filter(Boolean));
  const ios = mount({ os: 'ios' });
  const android = mount({ os: 'android' });
  ios.buttons.forEach((button, index) => assert.deepEqual(styleOf(button), styleOf(android.buttons[index])));
  for (const button of ios.buttons) {
    assert.equal(styleOf(button).minHeight, 44);
    const icon = button.children[0]({ pressed: false });
    assert.equal(icon.type.name, 'DockIcon');
    assert.equal(icon.props.size, ios.exports.tabIcon.full);
    assert.equal(button.props.accessibilityLargeContentTitle, button.props.accessibilityLabel);
    assert.equal(button.props.accessibilityRole, 'tab');
    button.props.onPress();
  }
  assert.deepEqual(ios.routes, ['discover', 'library', 'profile']);
  assert.equal(ios.buttons.filter(button => button.props.accessibilityState.selected)[0].props.accessibilityLabel, 'Perfil');
  const sidebar = mount({ side: true });
  assert.equal(sidebar.indicator, null);
  assert.deepEqual([...sidebar.buttons].map(button => button.props.accessibilityLabel), ['Inicio', 'Biblioteca', 'Perfil', 'Buscar']);
  assert.ok(JSON.stringify(sidebar.buttons[1].children[0]({ pressed: false })).includes('Biblioteca'));
  assert.equal(mount({ reduceMotion: true }).indicator, null);
});

test('what a page is opened with never takes the name of what the app writes on it', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/app/Listener.js', import.meta.url), 'utf8');
  const pages = source.match(/pushRoute\(\{[^\n]*/g);
  assert.ok(pages.length > 8);
  // A mood once came with its `page`, which the number of the page replaced: every one of them opened the same shelves.
  for (const page of pages) assert.doesNotMatch(page, /[{,] ?(?:page|lift)(?::|,| ?\})/, page);
});
