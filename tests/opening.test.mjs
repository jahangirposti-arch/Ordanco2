import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const nativeModules = {
  'react-native': "export const Platform = { OS: 'android' };",
  'react-native-reanimated': "export const Easing = { linear: x => x, bezier: () => x => x }; export const cubicBezier = () => '';",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (!Object.hasOwn(nativeModules, specifier)) return next(specifier, context);
    return { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true };
  },
});
const { openingLook } = await import('../src/app/opening.js');
const { brand, palettes } = await import('../src/theme/tokens.js');
hooks.deregister();

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the logo opens on the paper of the theme that was chosen, whatever the phone is in', () => {
  for (const theme of ['light', 'dark', 'amoled', 'silver']) {
    const { name, colours } = openingLook(theme, 'silver');
    assert.equal(name, theme);
    assert.deepEqual(colours.light, colours.dark);
    assert.equal(colours.dark.paper, palettes[theme].paper);
  }
  assert.equal(openingLook('light').colours.light.mark, brand.teal);
  assert.equal(openingLook('dark').colours.dark.mark, brand.cream);
});

test('with the theme of the phone it opens light by day and in the dark one that was chosen by night', () => {
  for (const night of ['dark', 'amoled', 'silver']) {
    const { name, colours } = openingLook('system', night);
    assert.equal(name, 'system-' + night);
    assert.equal(colours.light.paper, palettes.light.paper);
    assert.deepEqual(colours.dark, openingLook(night).colours.dark);
  }
  assert.equal(openingLook('system').name, 'system-dark');
});

test('the screen of Android and the one iOS starts with have those same colours', () => {
  const folder = 'modules/folio-opening/android/src/main/';
  const styles = Object.fromEntries(['values', 'values-night'].map(when => [when, Object.fromEntries([...read(`${folder}res/${when}/styles.xml`)
    .matchAll(/<style name="FolioOpening\.(\w+)" parent="([^"]+)"[^>]*?(?:\/>|>([\s\S]*?)<\/style>)/g)].map(([, name, parent, body = '']) => [name, { parent, body }]))]));
  const marks = { [brand.teal]: 'teal', [brand.cream]: 'cream', [palettes.silver.seaInk]: 'silver' };
  // What a style says, or the one it comes from.
  const item = (name, attribute) => {
    const { parent, body } = styles.values[name];
    return new RegExp(`android:${attribute}">([^<]+)<`).exec(body)?.[1] ?? item(parent.replace('FolioOpening.', ''), attribute);
  };
  const kotlin = read(folder + 'java/fm/folio/opening/FolioOpeningModule.kt');
  const drawn = ({ paper, mark }, style) => {
    assert.equal(item(style, 'windowSplashScreenBackground'), paper, style);
    assert.equal(item(style, 'windowSplashScreenAnimatedIcon'), '@drawable/folio_opening_' + marks[mark], style);
  };
  for (const [preference, night] of [['light'], ['dark'], ['amoled'], ['silver'], ['system', 'dark'], ['system', 'amoled'], ['system', 'silver']]) {
    const { name, colours } = openingLook(preference, night);
    const style = new RegExp(`"${name}" to R\\.style\\.FolioOpening_(\\w+)`).exec(kotlin)[1];
    if (preference === 'system') {
      drawn(colours.light, styles.values[style].parent.replace('FolioOpening.', ''));
      drawn(colours.dark, styles['values-night'][style].parent.replace('FolioOpening.', ''));
    } else drawn(colours.dark, style);
  }
  const [, splash] = JSON.parse(read('app.json')).expo.plugins.find(plugin => plugin[0] === 'expo-splash-screen');
  const { colours } = openingLook('system');
  assert.equal(splash.backgroundColor, colours.light.paper);
  assert.equal(splash.dark.backgroundColor, colours.dark.paper);
});
