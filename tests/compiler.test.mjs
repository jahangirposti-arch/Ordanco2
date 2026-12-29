import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const need = createRequire(import.meta.url);
const { transformSync } = need('@babel/core');
const compiler = need.resolve('babel-plugin-react-compiler');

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
  const files = ['app/BottomDock.js', 'app/FoldingDock.js', 'app/Listener.js', 'app/Navigation.js', 'app/TabLens.js', 'app/useNightstand.js', 'components/AlbumTitle.js', 'components/ArtistBubbles.js', 'components/ArtistName.js', 'components/ArtistTiles.js', 'components/ArtistWall.js', 'components/ArtistWall.web.js', 'components/Controls.js', 'components/CoverShelf.js', 'components/DiscoverTile.js', 'components/ListeningHalo.js', 'components/MusicRows.js', 'components/MusicShelves.js',
    'components/TastePicker.js', 'components/WaveHero.js', 'desk/CommandPalette.js', 'desk/DeskPanel.js', 'desk/DeskSidebar.js', 'desk/DeskStrip.js', 'desk/DeskTools.js', 'desk/DiscLink.js', 'desk/SongColumns.js', 'library/CoverArt.js', 'library/CoverDesigner.js', 'library/useAlbumLetters.js', 'playback/DeskBar.js', 'playback/DiscoverCard.js', 'playback/DiscoverFeed.js', 'playback/DriveMode.web.js', 'playback/LyricsView.js', 'playback/NightstandMode.js', 'playback/PlaybackDock.js', 'playback/PlaybackTimeline.js', 'playback/PlayerModal.js', 'playback/PlayerScreen.js', 'playback/QueueEditor.js',
    'screens/DiscoverScreen.js', 'screens/LibraryScreen.js', 'screens/ListeningRecap.js', 'screens/ListeningRecap.web.js', 'screens/ProfileScreen.js', 'screens/RecapPages.js', 'screens/SearchScreen.js'];
  const results = files.map(leftOut);
  assert.deepEqual(results.flatMap(result => result.left), []);
  assert.ok(results.every(result => result.compiled > 0));
});
