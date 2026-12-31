import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const { transformSync } = createRequire(import.meta.url)('@babel/core');
const codeOf = file => transformSync(readFileSync(new URL('../src/app/' + file, import.meta.url), 'utf8'),
  { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code;
const phone = codeOf('themeFade.js');
const computer = codeOf('themeFade.web.js');

function load(code, modules, globals = {}) {
  const exports = {};
  runInNewContext(code, { exports, require: id => modules[id], setTimeout, clearTimeout, Promise, requestAnimationFrame: act => act(), ...globals });
  return exports;
}
const onPhone = native => load(phone, { expo: { requireOptionalNativeModule: () => native }, '../theme/tokens.js': { durations: { emphasis: 260 } } });

test('the theme changes under a picture of the screen, which goes once', async () => {
  const done = [];
  const { fadeTheme, revealTheme } = onPhone({ hold: async () => { done.push('hold'); return true; }, release: async time => { done.push(time); } });
  await fadeTheme(() => done.push('theme'));
  assert.deepEqual(done, ['hold', 'theme']);
  revealTheme();
  revealTheme();
  assert.deepEqual(done, ['hold', 'theme', 260]);
});

test('without a picture, or with one that fails or never comes, the theme changes all the same', async () => {
  const release = async () => {};
  for (const native of [null, { remember() {} }, { hold: async () => false, release }, { hold: () => Promise.reject(new Error('no')), release }, { hold: () => new Promise(() => {}), release }]) {
    let changed = 0;
    await onPhone(native).fadeTheme(() => { changed++; });
    assert.equal(changed, 1);
  }
});

test('a theme that looks the same as before does not leave the picture there', async () => {
  let released = 0;
  await onPhone({ hold: async () => true, release: async () => { released++; } }).fadeTheme(() => {});
  await new Promise(resolve => setTimeout(resolve, 450));
  assert.equal(released, 1);
});

test('on Windows the page draws the theme inside of the transition, or at once where there is none', () => {
  const order = [];
  const modules = { 'react-dom': { flushSync: act => { act(); order.push('drawn'); } } };
  const settled = Promise.reject(new Error('skipped'));
  const startViewTransition = change => { order.push('before'); change(); return { ready: settled, finished: settled }; };
  load(computer, modules, { document: { startViewTransition } }).fadeTheme(() => order.push('theme'));
  assert.deepEqual(order, ['before', 'theme', 'drawn']);
  order.length = 0;
  load(computer, modules, { document: {} }).fadeTheme(() => order.push('theme'));
  assert.deepEqual(order, ['theme']);
});
