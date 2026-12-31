import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const need = createRequire(import.meta.url);
const { transformSync, traverse } = need('@babel/core');
const compiler = need.resolve('babel-plugin-react-compiler');

const source = new URL('../src/', import.meta.url);
const whatAGestureHears = new Set(['onBegin', 'onStart', 'onUpdate', 'onChange', 'onEnd', 'onFinalize', 'onTouchesDown', 'onTouchesMove', 'onTouchesUp', 'onTouchesCancelled']);

/** The functions of the gestures of a file that would run with the rest of the app and not with the finger. */
function besideTheFinger(file) {
  const path = fileURLToPath(new URL(file, source));
  const code = readFileSync(path, 'utf8');
  if (!/\bGesture\.[A-Z]/.test(code)) return null;
  const { ast } = transformSync(code, { filename: path, babelrc: false, configFile: false, code: false, ast: true, parserOpts: { plugins: ['jsx'] }, plugins: [need.resolve('react-native-worklets/plugin')] });
  const late = [];
  traverse(ast, { CallExpression({ node, scope }) {
    if (node.callee.type !== 'MemberExpression' || !whatAGestureHears.has(node.callee.property.name)) return;
    const [given] = node.arguments;
    // What the plugin knows as a worklet is no longer written as a function: it is made by a call.
    const made = given?.type === 'Identifier' ? scope.getBinding(given.name)?.path.node.init : given;
    if (!made || ['ArrowFunctionExpression', 'FunctionExpression'].includes(made.type)) late.push(`${file}:${node.callee.property.loc?.start.line} ${node.callee.property.name}`);
  } });
  return late;
}

/** The animated styles of a file that a component has only while something is so. */
function sometimesAnimated(file) {
  const path = fileURLToPath(new URL(file, source));
  const code = readFileSync(path, 'utf8');
  if (!code.includes('useAnimatedStyle(')) return [];
  const { ast } = transformSync(code, { filename: path, babelrc: false, configFile: false, code: false, ast: true, parserOpts: { plugins: ['jsx'] } });
  const found = [];
  traverse(ast, { JSXAttribute(attribute) {
    if (!/style$/i.test(attribute.node.name.name)) return;
    attribute.traverse({ 'ConditionalExpression|LogicalExpression'({ node, scope }) {
      for (const part of node.type === 'LogicalExpression' ? [node.right] : [node.consequent, node.alternate]) {
        const made = part.type === 'Identifier' ? scope.getBinding(part.name)?.path.node.init : null;
        if (made?.type === 'CallExpression' && made.callee.name === 'useAnimatedStyle') found.push(`${file}:${part.loc.start.line} ${part.name}`);
      }
    } });
  } });
  return found;
}

/** What the React Compiler leaves as it is written in a file, and why. */
function leftOut(file) {
  const path = fileURLToPath(new URL('../src/' + file, import.meta.url));
  const left = [];
  let compiled = 0;
  transformSync(readFileSync(path, 'utf8'), { filename: path, babelrc: false, configFile: false, code: false, parserOpts: { plugins: ['jsx'] },
    plugins: [[compiler, { target: '19', panicThreshold: 'none', logger: { logEvent(_, event) {
      if (event.kind === 'CompileSuccess') compiled++;
      else if (['CompileError', 'CompileSkip', 'PipelineError'].includes(event.kind)) left.push(`${file}:${event.fnLoc?.start?.line} ${event.detail?.reason ?? event.detail?.options?.reason ?? event.reason ?? event.kind}`);
    } } }]] });
  return { left, compiled };
}

// One line that the compiler does not understand (a parameter whose value is `object.field`, a condition inside a `try`) leaves
// its whole component without memory, in silence, and the app draws everything again with each song.
test('the compiler takes every component that is always on the screen', () => {
  const files = ['app/BottomDock.js', 'app/FoldingDock.js', 'app/Listener.js', 'app/Navigation.js', 'app/TabLens.js', 'app/useNightstand.js', 'components/AlbumTitle.js', 'components/AppAlert.js', 'components/ArtistBubbles.js', 'components/ArtistName.js', 'components/ArtistTiles.js', 'components/ArtistWall.js', 'components/ArtistWall.web.js', 'components/BeatingFavorite.js', 'components/Controls.js', 'components/CoverShelf.js', 'components/DiscoverTile.js', 'components/GlassCard.js', 'components/GlassDialog.js', 'components/GlassMenu.js', 'components/GlassSheet.js', 'components/ListeningHalo.js', 'components/MusicRows.js', 'components/MusicShelves.js',
    'components/TastePicker.js', 'components/WaveHero.js', 'desk/CommandPalette.js', 'desk/DeskPanel.js', 'desk/DeskSidebar.js', 'desk/DeskStrip.js', 'desk/DeskTools.js', 'desk/DiscLink.js', 'desk/SongColumns.js', 'library/CoverArt.js', 'library/CoverDesigner.js', 'library/PlaylistDialog.js', 'library/SongPicker.js', 'library/useAlbumLetters.js', 'playback/DeskBar.js', 'playback/DiscoverCard.js', 'playback/DiscoverFeed.js', 'playback/LyricsView.js', 'playback/PlaybackDock.js', 'playback/PlaybackTimeline.js', 'playback/PlayerModal.js', 'playback/PlayerScreen.js', 'playback/QueueEditor.js', 'playback/RoomMode.web.js', 'playback/StandMode.js',
    'screens/DiscoverScreen.js', 'screens/LibraryScreen.js', 'screens/ListeningRecap.js', 'screens/ListeningRecap.web.js', 'screens/ProfileScreen.js', 'screens/RecapPages.js', 'screens/SearchScreen.js'];
  const results = files.map(leftOut);
  assert.deepEqual(results.flatMap(result => result.left), []);
  assert.ok(results.every(result => result.compiled > 0));
});

// A gesture whose functions are not worklets still works, a little late, and what it writes in a shared value cannot be read at once: the
// songs stayed one behind the finger.
test('every gesture runs with the finger', () => {
  const files = readdirSync(source, { recursive: true }).map(name => String(name).replaceAll('\\', '/')).filter(name => /\.jsx?$/.test(name));
  const results = files.map(besideTheFinger).filter(Boolean);
  assert.ok(results.length > 10);
  assert.deepEqual(results.flat(), []);
});

// Reanimated gives a component back, half a second later, the last values its animated styles left (settledStyle), and never takes them away
// again: a style that goes leaves them there. The icon of the round button of the dock was at opacity 0 after a change of theme.
test('an animated style is never taken from a component that stays', () => {
  const files = readdirSync(source, { recursive: true }).map(name => String(name).replaceAll('\\', '/')).filter(name => /\.jsx?$/.test(name));
  assert.deepEqual(files.flatMap(sometimesAnimated), []);
});
