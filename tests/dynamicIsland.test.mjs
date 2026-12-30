import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const told = [];
globalThis.__island = { setIslandEmptyWhileOpen: isEmpty => told.push(isEmpty) };
const nativeModules = {
  'react-native': "export const Platform = { OS: 'ios', isPad: false }; export const PixelRatio = { get: () => 3 };",
  expo: "export const requireOptionalNativeModule = name => (name === 'FolioNowPlaying' ? globalThis.__island : null);",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (!Object.hasOwn(nativeModules, specifier)) return next(specifier, context);
    return { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true };
  },
});
const { emptyIslandWhileOpen, hasIsland } = await import('../src/playback/dynamicIsland.js');
hooks.deregister();

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('an iPhone with an island is told from one with a notch, upright and on its side', () => {
  const upright = top => ({ top, right: 0, left: 0 });
  for (const top of [59, 62, 68]) assert.equal(hasIsland(upright(top)), true, String(top));
  for (const top of [20, 44, 47, 50]) assert.equal(hasIsland(upright(top)), false, String(top));
  assert.equal(hasIsland(upright(48), 2), false);
  assert.equal(hasIsland({ top: 0, right: 59, left: 59 }), true);
});

test('the setting reaches the app of iOS', () => {
  emptyIslandWhileOpen(true);
  emptyIslandWhileOpen(false);
  assert.deepEqual(told, [true, false]);
  assert.match(read('modules/folio-now-playing/ios/FolioNowPlayingModule.swift'), /Function\("setIslandEmptyWhileOpen"\)/);
});

test('iOS always has the song, whose it is, and what another app stopped goes on by itself', () => {
  const patch = read('patches/expo-audio+58.0.12.patch');
  assert.match(patch, /\+ {2}public var emptiesIslandWhileOpen = false/, 'it is held back only when the listener asks');
  assert.match(patch, /MRMediaRemoteSetParentApplication/);
  assert.match(patch, /AVPlayer\.RateDidChangeReason\.audioSessionInterrupted/);
  assert.match(patch, /options\.contains\(\.shouldResume\)/, 'only when the other app says it is done');
  assert.doesNotMatch(patch, /\.gradle\//, 'nothing of a build on this computer');
});
