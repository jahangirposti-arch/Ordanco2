import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const { transformSync } = createRequire(import.meta.url)('@babel/core');
const { code } = transformSync(readFileSync(new URL('../src/app/Navigation.js', import.meta.url), 'utf8'), {
  configFile: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
});

// A chainable stand-in for Gesture.Pan(): every configuration call returns the same gesture.
const gesture = new Proxy({}, { get: (target, name) => (name === 'then' ? undefined : () => gesture) });

function mount({ os = 'ios', rtl = false, largeText = false, reduceMotion = false } = {}) {
  const routes = [];
  const styles = { tabStacked: { flexBasis: '50%' }, tabCompact: { flexDirection: 'row' } };
  const modules = {
    react: { memo: component => component, useEffect() {}, useRef: current => ({ current }), useCallback: fn => fn, useMemo: make => make(),
      createElement: (type, props, ...children) => ({ type, props, children }) },
    'react-native': { Platform: { OS: os }, I18nManager: { isRTL: rtl }, Pressable: 'Pressable', View: 'View', StyleSheet: { create: s => s } },
    'react-native-reanimated': { View: 'AnimatedView', useSharedValue: value => ({ get: () => value, set() {} }), useAnimatedStyle: read => read(),
      cancelAnimation() {}, withSpring: value => value, withTiming: value => value, withSequence: (...values) => values.at(-1) },
    'react-native-gesture-handler': { GestureDetector: 'GestureDetector', Gesture: { Pan: () => gesture } },
    'react-native-worklets': { scheduleOnRN() {} },
    '../theme/tokens.js': { springs: {}, durations: {}, alpha: value => value },
    '../theme/appearance.js': { useFolioTheme: () => ({ styles, color: {}, reduceMotion }) },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
  };
  const exports = {};
  runInNewContext(code, { exports, require: id => modules[id] ?? {} });
  const rendered = exports.Navigation({ tab: 'search', compact: true, largeText, onSelect: route => routes.push(route) });
  // With the lens shown, the bar sits inside the drag gesture that slides the lens between tabs.
  const bar = rendered.type === 'GestureDetector' ? rendered.children[0] : rendered;
  return { indicator: bar.children[0], buttons: bar.children[1], routes, dragged: rendered.type === 'GestureDetector' };
}

test('the dock pill starts at the selected tab before any native layout event, in both directions', () => {
  for (const rtl of [false, true]) {
    const { indicator } = mount({ rtl });
    const track = indicator.type(indicator.props);
    const pill = track.children[0];
    assert.equal(pill.props.style[1].width, '25%');
    assert.equal(pill.props.style[2].transform[0].translateX, rtl ? '-300%' : '300%');
    // At rest the lens is neither swollen nor stretched.
    assert.equal(pill.props.style[2].transform[1].scaleX, 1);
    assert.equal(pill.props.style[2].transform[2].scaleY, 1);
  }
});

test('the lens can be dragged between tabs, except with reduced motion or large text', () => {
  assert.equal(mount().dragged, true);
  assert.equal(mount({ reduceMotion: true }).dragged, false);
  assert.equal(mount({ largeText: true }).dragged, false);
});

test('compact tabs are the same on iOS and Android, keep all four actions and adapt to large type', () => {
  const styleOf = button => Object.assign({}, ...button.props.style({ pressed: false }).filter(Boolean));
  const ios = mount({ os: 'ios' });
  const android = mount({ os: 'android' });
  ios.buttons.forEach((button, index) => assert.deepEqual(styleOf(button), styleOf(android.buttons[index])));
  for (const button of ios.buttons) {
    assert.equal(styleOf(button).flexDirection, 'row');
    assert.equal(button.props.accessibilityRole, 'tab');
    button.props.onPress();
  }
  assert.deepEqual(ios.routes, ['discover', 'library', 'profile', 'search']);
  assert.equal(ios.buttons.filter(button => button.props.accessibilityState.selected)[0].props.accessibilityLabel, 'Buscar');
  const enlarged = mount({ largeText: true });
  assert.equal(enlarged.indicator, null);
  assert.equal(enlarged.buttons[0].props.style({ pressed: false })[2].flexBasis, '50%');
  assert.equal(mount({ reduceMotion: true }).indicator, null);
});
