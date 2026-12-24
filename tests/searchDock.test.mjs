import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createHold, createOpening, scrollFold, scrollReopen, still, unfolded } from '../src/app/scrollFold.js';
import { mergeSearchSources } from '../src/catalog/searchEntries.js';

const { transformFileSync } = createRequire(import.meta.url)('@babel/core');
function load(file, modules) {
  const plugins = ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'];
  const { code } = transformFileSync(fileURLToPath(new URL(file, import.meta.url)), { configFile: false, plugins });
  const exports = {};
  runInNewContext(code, { exports, global: globalThis, require: id => modules[id] ?? {} });
  return exports;
}

test('the Search landing page and its results, of every catalog, share one list', () => {
  let state = [], cursor = 0;
  const react = {
    memo: fn => fn, useMemo: fn => fn(), useCallback: fn => fn, useRef: current => ({ current }),
    createContext: value => ({ value }), use: context => context.value, useEffect() {}, useLayoutEffect: run => { run(); },
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = value; }];
    },
    createElement: (type, props, ...children) => ({ type, props, children }),
  };
  const shared = value => ({ get: () => value, set: next => { value = next; } });
  const modules = {
    react,
    'react-native': { Platform: { OS: 'ios' }, View: 'View', TextInput: 'Input', StyleSheet: { create: obj => obj }, Keyboard: { dismiss() {} } },
    '@shopify/flash-list': { FlashList: 'FlashList' },
    'react-native-reanimated': { useSharedValue: shared },
    './scrollFold.js': { createHold, createOpening, scrollFold, scrollReopen, still, unfolded },
    './tabScroll.js': { followWithTabBar() {} },
  };
  const chrome = load('../src/app/chrome.js', modules);
  const controller = chrome.useChromeController('search:');
  chrome.ChromeContext.value = controller.context;
  const song = { id: 'youtube:song', title: 'Azul', artist: 'Ana' };
  const other = { id: 'audius:song', title: 'Azul oscuro', artist: 'Eva' };
  const found = { youtube: song, audius: other };
  const asked = [];
  let waiting = false;
  const { SearchScreen } = load('../src/screens/SearchScreen.js', {
    ...modules,
    '../app/chrome.js': chrome,
    '../theme/appearance.js': { useNativeGlass: () => false, useFolioTheme: () => ({ color: {}, styles: {} }) },
    '../theme/tokens.js': { corner: {}, spacing: {}, touch: {} },
    '../library/listeningLibrary.js': { searchSuggestions: () => [] },
    '../services/musicBrainzService.js': { searchRecordings() {}, isMusicBrainzConfigured: () => true },
    '@tanstack/react-query': { useQuery: () => ({}), useInfiniteQuery: options => { if (options.enabled) asked.push('musicbrainz'); return {}; } },
    '../catalog/useCatalogResults.js': { useCatalogResults: ({ providerId, enabled }) => {
      if (enabled) asked.push(providerId);
      return { entries: [], request: { isLoading: waiting && providerId === 'youtube', data: enabled ? { pages: [{ tracks: [found[providerId]] }] } : undefined } };
    } },
    '../catalog/providers/audius.js': { audiusGenres: ['Electronic'] },
    '../catalog/localSearch.js': { matchLocalTracks: () => [] },
    '../catalog/searchEntries.js': { mergeSearchSources },
  });
  state = [];
  function render(query, keyboardOpen) {
    cursor = 0;
    return SearchScreen({ query, kind: 'songs', keyboardOpen, library: { preferences: {}, lists: [], searchHistory: [], followedArtists: [] },
      deviceTracks: [], frame: {}, bottomInset: 150, nav: {}, onRememberQuery() {} }).children[0];
  }
  const landing = render('', false);
  const field = render('Azul', true).props.ListHeaderComponent.children[1];
  field.children.find(child => child?.type === 'Input').props.onSubmitEditing();
  const results = render('Azul', false);
  assert.equal(landing.type, 'FlashList');
  assert.equal(results.type, landing.type);
  // One search asks every catalog, with YouTube Music's results on top.
  assert.deepEqual([...results.props.data].map(entry => entry.id), ['youtube:song', 'audius:song']);
  for (const id of ['youtube', 'audius', 'musicbrainz']) assert.ok(asked.includes(id));
  assert.equal(results.props.onScroll, landing.props.onScroll);
  assert.equal(landing.props.alwaysBounceVertical, true);
  let target;
  results.props.ref.current = { scrollToOffset: options => { target = options.offset; } };
  controller.scrollToTop();
  assert.equal(target, 0);

  // The page offset only tells the status bar that content passes under it.
  results.props.onScroll({ nativeEvent: { contentOffset: { y: 80 } } });
  assert.equal(controller.edge.get(), 1);

  // Scrolling up opens the system bar far from the top, and it is free to minimize again before the next swipe.
  const scrollTo = (y, height = 3000) => results.props.onScroll({ nativeEvent: { contentOffset: { y },
    contentSize: { height }, layoutMeasurement: { height: 800 } } });
  scrollTo(900);
  assert.equal(controller.hold.get(), false);
  scrollTo(890);
  scrollTo(880);
  assert.equal(controller.hold.get(), true);
  results.props.onScrollBeginDrag();
  assert.equal(controller.hold.get(), false);
  // Every swipe up asks again, and turning down lets go.
  scrollTo(870);
  scrollTo(850);
  assert.equal(controller.hold.get(), true);
  scrollTo(860);
  assert.equal(controller.hold.get(), false);
  // The bounce at the end of the list is not scrolling up.
  scrollTo(2260);
  scrollTo(2200);
  assert.equal(controller.hold.get(), false);

  // Nothing shows until YouTube Music answers, so its results never push others down.
  waiting = true;
  assert.equal(render('Azul', false).props.data.length, 0);
  waiting = false;
});

test('iPhone shows the system tab bar alone, which minimizes by itself on scroll, with the mini player as its accessory', () => {
  const items = ['discover', 'library', 'profile', 'search'].map(id => ({ id, label: id }));
  const modules = glass => ({
    react: { createElement: (type, props, ...children) => ({ type, props, children }), useState: value => [typeof value === 'function' ? value() : value, () => {}],
      useLayoutEffect() {}, useMemo: make => make(), useSyncExternalStore: (_, get) => get() },
    'react-native': { Platform: { OS: 'ios', Version: '26.0' }, useWindowDimensions: () => ({ width: 393, height: 852 }), View: 'View', StyleSheet: { create: obj => obj } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 83 }) },
    'react-native-screens': { Tabs: { Host: 'Host', Screen: 'Screen' } },
    'react-native-reanimated': { View: 'AnimatedView' },
    '../components/LiquidGlass.jsx': { NATIVE_GLASS: glass },
    '../theme/appearance.js': { FolioTheme: { Provider: 'Theme' }, useFolioTheme: () => ({ color: { accent: '#0D3030' }, styles: {} }) },
    '../theme/tokens.js': { durations: {}, spacing: { xs: 8 } },
    './DockNotice.js': { DockNotice: 'DockNotice' },
    './SelectionBar.js': { selectionBarHeight: 56 },
    './scrollFold.js': { createHold },
    './Navigation.js': { tabs: items, tabSymbols: Object.fromEntries(items.map(({ id }) => [id, [id, id + '.fill']])) },
  });
  const selected = [];
  const accessory = environment => environment;
  const hold = createHold();
  const draw = ({ type, props: own, children }) => type({ ...own, children: children[0] });
  const props = { hold, tab: 'search', visited: ['search'], renderTab() {}, accessory, gutter: 20, barTheme: { scheme: 'dark', color: { accent: '#F0A0B0' } }, onSelect: id => selected.push(id) };
  const [shell, { children: [floating] }] = load('../src/app/NativeTabs.js', modules(true)).NativeTabs(props).children;
  const host = draw(shell);
  assert.equal(host.type, 'Host');
  assert.ok(!('tabBarHidden' in host.props));
  assert.equal(host.props.ios.tabBarMinimizeBehavior, 'onScrollDown');
  hold.set(true);
  assert.equal(draw(shell).props.ios.tabBarMinimizeBehavior, 'never');
  hold.set(false);
  // Only Buscar is the system's search tab.
  assert.deepEqual(host.children[0].map(screen => screen.props.ios.role), [undefined, undefined, undefined, 'search']);
  assert.equal(host.props.ios.prominentScreenKey, 'search');
  // The bar wears the colours of the page under it.
  assert.equal(host.props.ios.tabBarTintColor, '#F0A0B0');
  assert.equal(host.props.colorScheme, 'dark');
  assert.deepEqual(['regular', 'inline'].map(host.props.ios.bottomAccessory), ['regular', 'inline']);
  assert.equal(floating, null);
  assert.deepEqual(host.children[0].map(screen => screen.props.screenKey), items.map(item => item.id));
  const press = (selectedScreenKey, isRepeated = false) => host.props.onTabSelected({ nativeEvent: { selectedScreenKey, isRepeated, actionOrigin: 'user', provenance: 1 } });
  press('library');
  press('search');
  press('search', true);
  assert.deepEqual(selected, ['library', 'search']);

  // Before iOS 26 the mini player floats above the same bar.
  const [plain, { children: [player] }] = load('../src/app/NativeTabs.js', modules(false)).NativeTabs(props).children;
  assert.equal(draw(plain).props.ios.bottomAccessory, undefined);
  assert.equal(player.children[0], 'floating');
  // It stands on the bar, wherever the bar is.
  assert.equal(draw(player).props.style.at(-1).bottom, 91);
});
