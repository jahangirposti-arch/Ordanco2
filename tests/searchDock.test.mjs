import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { scrollFold, unfolded } from '../src/app/scrollFold.js';
import { mergeSearchSources } from '../src/catalog/searchEntries.js';
import { searchKind, searchKinds } from '../src/catalog/searchKinds.js';
import { getLayoutMetrics, searchesBelow } from '../src/theme/layout.js';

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
    './scrollFold.js': { scrollFold, unfolded },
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
    '../theme/tokens.js': { corner: {}, spacing: {}, touch: {}, keyRadius: size => size / 2, buttonSize: {}, songRow: {} },
    '../components/SearchField.js': { SearchField: 'SearchField' },
    '../components/Controls.js': { SegmentedControl: 'Kinds', Filters: 'Filters' },
    '../catalog/searchKinds.js': { searchKinds },
    '../library/listeningLibrary.js': { searchSuggestions: () => [] },
    '../services/musicBrainzService.js': { searchRecordings() {}, isMusicBrainzConfigured: () => true },
    '@tanstack/react-query': { useQuery: () => ({}), useInfiniteQuery: options => { if (options.enabled) asked.push('musicbrainz'); return {}; } },
    '../catalog/useCatalogResults.js': { useCatalogResults: ({ providerId, enabled }) => {
      if (enabled) asked.push(providerId);
      return { entries: [], request: { isLoading: waiting && providerId === 'youtube', data: enabled ? { pages: [{ tracks: [found[providerId]] }] } : undefined } };
    } },
    '../catalog/providers/audius.js': { audiusGenres: ['Electronic'] },
    '../catalog/localSearch.js': { matchLocalTracks: () => [] },
    '../catalog/searchEntries.js': { mergeSearchSources, closestKnownTerm: () => null },
  });
  state = [];
  function render(query, keyboardOpen, fieldBelow = false) {
    cursor = 0;
    return SearchScreen({ query, kind: 'songs', keyboardOpen, fieldBelow, library: { preferences: {}, lists: [], searchHistory: [], followedArtists: [] },
      deviceTracks: [], frame: {}, layout: getLayoutMetrics({ width: 390, height: 844, isIPhone: true }), bottomInset: 150, nav: {}, onRememberQuery() {} }).children[0];
  }
  const landing = render('', false);
  const has = (page, type) => page.props.ListHeaderComponent.children.some(child => child?.type === type);
  // What to look for is asked once there is something to look for, and the field is there only where it is not in the dock.
  assert.deepEqual([has(landing, 'SearchField'), has(landing, 'Kinds')], [true, false]);
  assert.deepEqual([has(render('', true, true), 'SearchField'), has(render('', true, true), 'Kinds')], [false, true]);
  render('Azul', true).props.ListHeaderComponent.children.find(child => child?.type === 'SearchField').props.onSubmit('Azul');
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

  // The dock folds as the results go down and comes back as they go up, far from the top too.
  const scrollTo = (y, height = 3000) => results.props.onScroll({ nativeEvent: { contentOffset: { y },
    contentSize: { height }, layoutMeasurement: { height: 800 } } });
  scrollTo(900);
  assert.equal(controller.fold.get(), 1);
  scrollTo(880);
  assert.equal(controller.fold.get(), 0);
  // The bounce at the end of the list is not scrolling up.
  scrollTo(2260);
  scrollTo(2200);
  assert.equal(controller.fold.get(), 1);

  // Nothing shows until YouTube Music answers, so its results never push others down.
  waiting = true;
  assert.equal(render('Azul', false).props.data.length, 0);
  // Then all of it is one list, without saying where each thing is from nor letting it be chosen.
  waiting = false;
  assert.deepEqual([...render('Azul', false).props.data].map(entry => entry.id), ['youtube:song', 'audius:song']);
  assert.equal(has(render('Azul', false), 'Filters'), false);
});

test('the field of Buscar takes the place of the tabs only on a phone held upright, with text of a usual size', () => {
  const below = (dimensions, insets) => searchesBelow(getLayoutMetrics({ isIPhone: true, ...dimensions }, insets));
  assert.equal(below({ width: 393, height: 852 }), true);
  assert.equal(below({ width: 320, height: 568 }), true);
  assert.equal(below({ width: 852, height: 393 }), false);
  assert.equal(below({ width: 393, height: 852, fontScale: 1.6 }), false);
  assert.equal(below({ width: 820, height: 1180, isIPhone: false }), false);
  assert.equal(searchKind('radio').label, 'Radio');
  assert.equal(searchKind('nothing').id, 'songs');
});

test('iPhone keeps the system tabs, whose own bar is never shown: the dock is the same one in every page', () => {
  const items = ['discover', 'library', 'profile', 'search'].map(id => ({ id, label: id }));
  const { NativeTabs } = load('../src/app/NativeTabs.js', {
    react: { createElement: (type, props, ...children) => ({ type, props, children }), useState: value => [value, () => {}] },
    'react-native-screens': { Tabs: { Host: 'Host', Screen: 'Screen' } },
    '../theme/appearance.js': { useFolioTheme: () => ({ color: { paper: '#061B1B' } }) },
    './Navigation.js': { tabs: items },
  });
  const selected = [];
  const host = NativeTabs({ tab: 'search', visited: ['discover', 'search'], onSelect: id => selected.push(id), renderTab: id => 'page of ' + id });
  assert.equal(host.type, 'Host');
  assert.equal(host.props.tabBarHidden, true);
  assert.equal(host.props.navStateRequest.selectedScreenKey, 'search');
  const [screens] = host.children;
  assert.deepEqual(screens.map(screen => screen.props.screenKey), items.map(item => item.id));
  // Only what has been opened is drawn.
  assert.deepEqual(screens.map(screen => screen.children[0]), ['page of discover', null, null, 'page of search']);
  const answer = selectedScreenKey => host.props.onTabSelected({ nativeEvent: { selectedScreenKey, provenance: 1 } });
  answer('search');
  answer('library');
  assert.deepEqual(selected, ['library']);
});
