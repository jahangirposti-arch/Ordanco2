import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { artistListening, listeningLine, portraitUrls } from '../src/screens/artistPage.js';

const nativeModules = {
  'react-native': "export const Platform = { OS: 'android' };",
  'react-native-reanimated': "export const Easing = { linear: x => x, bezier: () => x => x }; export const cubicBezier = () => '';",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(nativeModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { averageColor, between, contrast, letterColors, mainColor, playTone, rgbOf, tonedPalette, toneOn } = await import('../src/theme/coverTone.js');
const { deskTone } = await import('../src/theme/deskTone.js');
const { palettes } = await import('../src/theme/tokens.js');
hooks.deregister();

test('the table of a computer is tinted by the cover and what is written on it is still read', () => {
  for (const [name, palette] of Object.entries(palettes)) {
    const light = name === 'light';
    const bare = deskTone(palette, null, light);
    assert.match(bare, /^#[0-9a-f]{6}$/);
    const tones = [[1, 0, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0], [1, .9, 0], [.4, .1, .6]].map(rgb => deskTone(palette, rgb, light));
    for (const tone of [bare, ...tones]) {
      assert.ok(contrast(palette.ink, tone) >= 7, `${name} ink on ${tone}`);
      assert.ok(contrast(palette.soft, tone) >= 4.5, `${name} soft on ${tone}`);
    }
    assert.ok(new Set(tones).size > 3, `${name} takes the colour of the cover`);
  }
});

test('what is drawn on the page in the colour of a cover stands out on it, by day and by night', () => {
  for (const { paper, accent } of Object.values(palettes)) {
    for (const rgb of [[1, 0, 0], [0, 0, 1], [1, .9, 0], [.1, .5, .3], [.9, .6, .7], [.06, .02, .1]]) {
      const tone = toneOn(rgb, paper, accent);
      assert.match(tone, /^#[0-9a-f]{6}$/);
      assert.ok(contrast(tone, paper) >= 4.4, `${rgb} on ${paper}: ${tone}`);
    }
    assert.equal(toneOn(null, paper, accent), accent);
    assert.equal(toneOn([.5, .5, .5], paper, accent), accent);
  }
});

test('Reproducir takes the colour of the picture of its page, and what is written on it is read', () => {
  const hueOf = hex => {
    const [r, g, b] = rgbOf(hex);
    const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    return Math.round(60 * (top === r ? ((g - b) / (top - low) + 6) % 6 : top === g ? (b - r) / (top - low) + 2 : (r - g) / (top - low) + 4));
  };
  const pictures = { 0: [.8, .1, .1], 120: [.1, .5, .1], 220: [.1, .2, .4], 50: [1, .85, .1], 280: [.2, .05, .28] };
  for (const [hue, main] of Object.entries(pictures)) {
    // The page in the colours of its picture, and those that keep the ones of the app.
    for (const palette of [tonedPalette(main), ...Object.values(palettes)]) {
      const tone = playTone({ main, second: null }, palette);
      assert.notEqual(tone, palette.ink);
      assert.ok(contrast(tone, palette.paper) >= 4.4, `${tone} on ${palette.paper}`);
      const off = Math.abs(hueOf(tone) - Number(hue));
      assert.ok(Math.min(off, 360 - off) <= 12, `${tone} is not of the hue ${hue}`);
    }
  }
  // Without a picture, and with one in black and white, however dark: the ink of the theme.
  const { dark } = palettes;
  for (const picture of [null, undefined, { main: [.5, .5, .5] }, { main: [.12, .1, .07] }, { main: [.95, .94, .9] }]) assert.equal(playTone(picture, dark), dark.ink);
});

test('a thumbhash gives the average colour of its picture', () => {
  // Header fields of 6 bits: lightness 32, P (blue-yellow) 32, Q (red-green) 48.
  const header = 32 | 32 << 6 | 48 << 12;
  const hash = Buffer.from([header & 255, (header >> 8) & 255, header >> 16, 0, 0, 0]).toString('base64');
  const [r, g, b] = averageColor(hash);
  assert.ok(r > g + .3 && r > b, `reddish: ${[r, g, b]}`);
  assert.equal(averageColor(''), null);
  assert.equal(averageColor(undefined), null);
});

test('a picture of two opposite colours takes one of them, not the grey between', () => {
  const header = 32 | 32 << 6 | 32 << 12;
  const tail = 3 | 63 << 9;
  // Half bytes of every wave at rest, but for the red-green one from left to right (the 20th: 14 of light, 5 of P).
  const waves = Array(24).fill(8);
  waves[19] = 15;
  const bytes = [header & 255, (header >> 8) & 255, header >> 16, tail & 255, tail >> 8];
  for (let index = 0; index < waves.length; index += 2) bytes.push(waves[index] | waves[index + 1] << 4);
  const hash = Buffer.from(bytes).toString('base64');
  const spread = rgb => Math.max(...rgb) - Math.min(...rgb);
  assert.ok(spread(averageColor(hash)) < .06, `average: ${averageColor(hash)}`);
  assert.ok(spread(mainColor(hash)) > .2, `main: ${mainColor(hash)}`);
  // Without enough colour, or without a picture, it is the average.
  const grey = Buffer.from([header & 255, (header >> 8) & 255, header >> 16, 3, 0, 0]).toString('base64');
  assert.deepEqual(mainColor(grey), averageColor(grey));
  assert.equal(mainColor(''), null);
});

test('every picture gives a palette with legible text and a button that stands out', () => {
  const colors = [null, [0, 0, 0], [1, 1, 1], [.5, .5, .5]];
  for (let hue = 0; hue < 360; hue += 15) for (const [high, low] of [[1, 0], [.8, .5], [.3, .1]]) {
    const wave = offset => low + (high - low) * (.5 + .5 * Math.cos((hue - offset) * Math.PI / 180));
    colors.push([wave(0), wave(120), wave(240)]);
  }
  for (const rgb of colors) {
    const color = tonedPalette(rgb);
    for (const surface of ['paper', 'wash']) for (const role of ['ink', 'soft', 'faint', 'accent']) {
      assert.ok(contrast(color[role], color[surface]) >= 4.5, `${role} on ${surface} for ${rgb}: ${contrast(color[role], color[surface])}`);
    }
    assert.ok(contrast(color.onAction, color.action) >= 4.5, `button text for ${rgb}`);
    assert.ok(contrast(color.action, color.paper) >= 2, `button on the page for ${rgb}: ${contrast(color.action, color.paper)}`);
  }
});

test('the artist picture is asked for as a portrait, with the given ones as a fallback', () => {
  const image = 'https://lh3.googleusercontent.com/abc=w1200-h1200-l90-rj';
  assert.deepEqual(portraitUrls({ artworkLargeUrls: [image] }), ['https://lh3.googleusercontent.com/abc=w1080-h1440-p-l90-rj', image]);
  // Along the top of a page in a computer it lies down.
  assert.deepEqual(portraitUrls({ artworkLargeUrls: [image] }, true), ['https://lh3.googleusercontent.com/abc=w1530-h900-p-l90-rj', image]);
  assert.deepEqual(portraitUrls({ artworkUrl: 'https://audius.example/480x480.jpg' }), ['https://audius.example/480x480.jpg']);
  assert.deepEqual(portraitUrls({}), []);
});

test('the listener sees their figures with an artist only once they have listened', () => {
  const summary = { topArtists: [{ id: 'UC1', name: 'Ana', plays: 9, seconds: 7300 }, { name: 'Eva', plays: 2, seconds: 240 }] };
  assert.deepEqual(artistListening(summary, { id: 'UC1', name: 'Ana' }), { rank: 1, plays: 9, hours: 2, minutes: 122 });
  assert.deepEqual(artistListening(summary, { id: 'UC2', name: 'EVA' }), { rank: 2, plays: 2, hours: 0, minutes: 4 });
  assert.equal(artistListening(summary, { id: 'UC3', name: 'Leo' }), null);
  assert.equal(artistListening(undefined, { id: 'UC3', name: 'Leo' }), null);
  assert.equal(listeningLine({ rank: 8, plays: 10, hours: 0, minutes: 22 }), 'Tu nº 8, con 10 escuchas y 22 min');
  assert.equal(listeningLine({ rank: 1, plays: 1, hours: 2, minutes: 122 }), 'Tu nº 1, con 1 escucha y 2 h');
  assert.equal(listeningLine({ rank: 3, plays: 2, hours: 0, minutes: 0 }), 'Tu nº 3, con 2 escuchas');
});

test('the colours of a name are those of the picture, and can be read on the page', () => {
  const hueOf = hex => { const [r, g, b] = rgbOf(hex); const max = Math.max(r, g, b), range = max - Math.min(r, g, b); return ((max === r ? (g - b) / range + 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4) % 6) * 60; };
  const apart = (a, b) => { const d = Math.abs(hueOf(a) - hueOf(b)); return Math.min(d, 360 - d); };
  for (const [main, other] of [['#a5673f', '#5b7fa8'], ['#35608c', null], ['#c7a92b', '#8c2f2f'], ['#5a3a80', null]]) {
    const paper = tonedPalette(rgbOf(main)).paper;
    for (const ground of [paper, '#f6f1e9']) {
      const { bright, second, deep } = letterColors(rgbOf(main), other && rgbOf(other), ground);
      assert.ok(contrast(bright, ground) >= 4.4 && contrast(second, ground) >= 4.4, [main, ground, bright, second].join(' '));
      assert.ok(contrast(deep, ground) >= 1.8);
      assert.ok(apart(bright, main) < 4 && apart(deep, main) < 5, 'the main colour keeps its hue');
      assert.ok(apart(second, other ?? main) < 8, 'and the second is the other one of the picture, or a shade of the only one');
      assert.equal(new Set([bright, second, deep]).size, 3);
    }
  }
  assert.equal(new Set(Object.values(letterColors([.5, .5, .5], null, '#262626')).map(hex => rgbOf(hex)[0] - rgbOf(hex)[2])).size, 1, 'a picture without colour keeps its greys');
  assert.equal(between('#000000', '#ffffff', .5), '#808080');
  assert.equal(between('#102030', '#ffffff', 0), '#102030');
});
