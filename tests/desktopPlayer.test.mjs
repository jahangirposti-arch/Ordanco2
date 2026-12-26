import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { addressOf, Deck } from '../desktop/bridge/deck.js';

/** The audio element of a page, moved by hand. */
class FakeAudio extends EventTarget {
  constructor() {
    super();
    Object.assign(this, { src: '', paused: true, ended: false, seeking: false, readyState: 0, currentTime: 0, duration: NaN, volume: 1, playbackRate: 1, error: null, muted: false });
  }
  tell(name, changes = {}) { Object.assign(this, changes); this.dispatchEvent(new Event(name)); }
  removeAttribute(name) { this[name] = ''; }
  load() { Object.assign(this, { readyState: 0, currentTime: 0, duration: NaN, ended: false, error: null }); this.tell('emptied'); }
  async play() { this.paused = false; this.tell('play'); }
  pause() { if (!this.paused) this.tell('pause', { paused: true }); }
}
const opened = () => {
  const audio = new FakeAudio();
  const deck = new Deck(500, () => audio);
  const told = [];
  deck.addListener('playbackStatusUpdate', status => told.push(status));
  return { audio, deck, told };
};

test('a song of the network goes through the process of Windows, and one of the app does not', () => {
  assert.equal(addressOf(null), null);
  assert.equal(addressOf({ uri: 'app://ondarco/files/documents/a.mp3' }), 'app://ondarco/files/documents/a.mp3');
  const address = new URL(addressOf({ uri: 'https://a.es/b?c=1&d=2', headers: { 'User-Agent': 'Ondarco' } }), 'app://ondarco');
  assert.equal(address.pathname, '/stream');
  assert.equal(address.searchParams.get('u'), 'https://a.es/b?c=1&d=2');
  assert.equal(address.searchParams.get('a'), 'Ondarco');
});

test('the player says when it waits, when it sounds and when the song is over, once', t => {
  const { audio, deck, told } = opened();
  t.after(() => deck.pause());
  deck.replace({ uri: 'https://a.es/b' });
  assert.equal(deck.isLoaded, false);
  assert.equal(deck.isBuffering, true);
  deck.play();
  assert.equal(deck.playing, false);
  assert.equal(deck.currentStatus.timeControlStatus, 'waitingToPlayAtSpecifiedRate');
  audio.tell('playing', { readyState: 4, duration: 200 });
  assert.equal(deck.playing, true);
  assert.equal(deck.duration, 200);
  audio.tell('waiting', { readyState: 2 });
  assert.equal(deck.playing, false);
  assert.equal(deck.isBuffering, true);
  audio.tell('playing', { readyState: 4 });
  told.length = 0;
  audio.tell('pause', { paused: true, ended: true, currentTime: 200 });
  audio.tell('ended');
  assert.deepEqual(told.map(status => status.didJustFinish), [true]);
});

test('a song that cannot be opened says why, and the next one starts clean', t => {
  const { audio, deck } = opened();
  t.after(() => deck.pause());
  deck.replace('https://a.es/b');
  audio.tell('error', { error: { code: 4, message: '' } });
  assert.equal(deck.currentStatus.playbackState, 'failed');
  assert.match(deck.currentStatus.error, /no está disponible/);
  deck.replace('https://a.es/c');
  assert.equal(deck.failure, null);
  deck.volume = 3;
  assert.equal(audio.volume, 1);
  deck.volume = NaN;
  assert.equal(audio.volume, 0);
  assert.equal(deck.duration, 0);
  audio.duration = Infinity;
  assert.equal(deck.duration, 0);
});

test('only the version for Windows takes what desktop/bridge has in place of the native modules', () => {
  const require = createRequire(import.meta.url);
  const root = fileURLToPath(new URL('..', import.meta.url));
  const { resolver } = require('../metro.config.js');
  const found = { type: 'sourceFile', filePath: join(root, 'src', 'app', 'device.js') };
  const resolve = (name, platform, filePath) => resolver.resolveRequest({ resolveRequest: () => ({ ...found, filePath }), originModulePath: join(root, 'src', 'index.js') }, name, platform).filePath;
  for (const name of ['expo-audio', 'expo-sqlite', 'expo-file-system', '@react-native-async-storage/async-storage']) {
    assert.ok(existsSync(resolve(name, 'web', 'elsewhere.js')), name);
    assert.ok(resolve(name, 'web', 'elsewhere.js').startsWith(join(root, 'desktop', 'bridge')), name);
  }
  for (const platform of ['ios', 'android']) {
    assert.equal(resolve('expo-audio', platform, 'elsewhere.js'), 'elsewhere.js');
    assert.equal(resolve('./device.js', platform, found.filePath), found.filePath);
  }
  assert.equal(resolve('./device.js', 'web', found.filePath), join(root, 'src', 'app', 'device.web.js'));
  const shell = join(root, 'src', 'app', 'App.js');
  assert.equal(resolve('./App.js', 'web', shell), shell);
  for (const place of ['C:/a/node_modules/react-native-web/dist/exports/BackHandler/index.js', '\0shim:react-native-web/dist/exports/BackHandler/index.js']) {
    assert.equal(resolve('react-native', 'web', place), join(root, 'desktop', 'bridge', 'backHandler.js'));
  }
  assert.ok([resolver.blockList].flat().some(rule => rule.test(join(root, 'desktop', 'node_modules', 'electron', 'index.js'))));
  assert.ok(![resolver.blockList].flat().some(rule => rule.test(join(root, 'desktop', 'bridge', 'audio.js'))));
});
