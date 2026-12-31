import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const nativeModules = {
  'react-native': `
    export const Platform = { OS: 'android' };
    export const StyleSheet = { create: styles => styles, hairlineWidth: .5, absoluteFill: {} };
  `,
  'react-native-reanimated': `
    export const Easing = { linear: x => x, bezier: () => x => x };
    export const cubicBezier = () => 'cubic-bezier';
  `,
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(nativeModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(nativeModules[specifier]), shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { brand, fallbackHue, genreHues, genreTones, fallbackHues, palettes, schemeFor, strongPalette, touch, type } = await import('../src/theme/tokens.js');
const { stylesFor } = await import('../src/theme/styles.js');
hooks.deregister();

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

for (const [name, color] of Object.entries(palettes)) {
  test(`the ${name} palette keeps text legible`, () => {
    for (const surface of ['paper', 'wash']) {
      assert.ok(contrast(color.ink, color[surface]) >= 12, `ink on ${surface}`);
      assert.ok(contrast(color.soft, color[surface]) >= 4.5, `soft on ${surface}: ${contrast(color.soft, color[surface]).toFixed(2)}`);
      assert.ok(contrast(color.faint, color[surface]) >= 4.5, `faint on ${surface}: ${contrast(color.faint, color[surface]).toFixed(2)}`);
      assert.ok(contrast(color.accent, color[surface]) >= 4.5, `accent text on ${surface}: ${contrast(color.accent, color[surface]).toFixed(2)}`);
    }
    assert.ok(contrast(color.onAccent, color.accent) >= 4.5, 'the glyph on the play disc');
    // A switch that is off is still a control: its groove stands out from the row it is on, and from the one that is on.
    assert.ok(contrast(color.track, color.wash) >= 3, `switch on wash: ${contrast(color.track, color.wash).toFixed(2)}`);
    assert.ok(contrast(color.track, color.accent) >= 2, `switch off and on: ${contrast(color.track, color.accent).toFixed(2)}`);
  });
}

test('active controls use the logo teal in light mode and its lighter tint on dark surfaces', () => {
  assert.equal(brand.teal, '#0D3030');
  assert.equal(palettes.light.accent, brand.teal);
  for (const palette of [palettes.dark, palettes.amoled]) {
    assert.equal(palette.accent, brand.tealOnDark);
    assert.ok(luminance(palette.accent) > luminance(brand.teal));
  }
});

test('the silver theme has no colour of its own, and what is chosen in it is told from the type', () => {
  const { silver } = palettes;
  const channels = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  for (const [name, value] of Object.entries(silver)) {
    if (name === 'danger' || name === 'accent' || !/^#[0-9A-F]{6}$/i.test(value)) continue;
    assert.ok(Math.max(...channels(value)) - Math.min(...channels(value)) <= 18, name + ' is a grey: ' + value);
  }
  const [red, , blue] = channels(silver.accent);
  assert.ok(blue - red >= 32 && contrast(silver.ink, silver.accent) >= 1.6, 'the accent beside the type');
  // As dark as a screen that turns its pixels off can be.
  assert.equal(silver.paper, '#000000');
});

test('every fallback colour keeps white text and the accent disc legible', () => {
  for (const hue of fallbackHues) {
    assert.ok(contrast('#FFFFFF', hue) >= 7, `white on ${hue}: ${contrast('#FFFFFF', hue).toFixed(2)}`);
    assert.ok(contrast(palettes.dark.accent, hue) >= 2, `accent on ${hue}`);
  }
});

test('the name of a genre is read over its colour, in its tile and at the head of its page, which nothing darkens', () => {
  for (const hue of genreHues) assert.ok(contrast(brand.cream, hue) >= 4.5, `cream on ${hue}: ${contrast(brand.cream, hue).toFixed(2)}`);
  for (const { ground } of genreTones('dark')) assert.ok(contrast(brand.cream, ground) >= 7, `cream on ${ground}`);
});

test('a song always gets the same fallback colour', () => {
  const song = { id: 'youtube:abcdefghijk' };
  assert.equal(fallbackHue(song), fallbackHue({ ...song }));
  assert.ok(fallbackHues.includes(fallbackHue(song)));
  assert.ok(fallbackHues.includes(fallbackHue(null)));
});

test('the automatic theme is the light one by day and, at night, the dark one that was chosen for it', () => {
  assert.equal(schemeFor('system', 'light', 'silver'), 'light');
  assert.equal(schemeFor('system', 'dark', 'silver'), 'silver');
  assert.equal(schemeFor('system', 'dark', 'amoled'), 'amoled');
  // A library from before there was a choice, a system that does not say, and what is not a dark theme.
  assert.equal(schemeFor('system', 'dark'), 'dark');
  assert.equal(schemeFor('system', null, 'silver'), 'silver');
  assert.equal(schemeFor('system', 'dark', 'light'), 'dark');
  assert.equal(schemeFor('system', 'dark', 'coral'), 'dark');
  // One chosen by hand does not look at the system.
  assert.equal(schemeFor('amoled', 'light', 'silver'), 'amoled');
  assert.equal(schemeFor('light', 'dark', 'silver'), 'light');
});

test('touch targets follow each platform and labels are never set in capitals', () => {
  assert.equal(touch.min, 48, 'Android asks for 48 dp');
  assert.equal(type.overline.textTransform, undefined);
  for (const role of ['title2', 'title3', 'headline', 'body']) assert.equal(type[role].fontFamily, undefined, role + ' uses the platform face');
});

test('a segment can take the width of its label on iOS and Android too', () => {
  // Yoga reads a basis of 'auto' as 0 wherever the `flex` shorthand is set, so four labels would share the row evenly.
  const { searchKind } = stylesFor(palettes.dark);
  assert.equal(searchKind.flex, undefined);
  assert.deepEqual([searchKind.flexGrow, searchKind.flexShrink, searchKind.flexBasis], [1, 1, 0]);
  assert.ok(searchKind.minHeight >= touch.min);
});

test('more contrast makes every text at least as strong, in both schemes', () => {
  for (const palette of [palettes.dark, palettes.light]) {
    const strong = strongPalette(palette);
    for (const name of ['soft', 'faint']) assert.ok(contrast(strong[name], strong.paper) > contrast(palette[name], palette.paper), name);
    assert.ok(contrast(strong.faint, strong.elevated) >= 4.5);
    assert.equal(strong.ink, palette.ink);
    assert.equal(strong.accent, palette.accent);
  }
});

test('the tiles of the genres keep white type legible, and at night they are darker than their mark', () => {
  for (const scheme of ['light', 'dark', 'amoled', 'silver']) {
    for (const { ground, arcs } of genreTones(scheme)) {
      assert.ok(contrast('#FFFFFF', ground) >= 4.5, `${scheme} ${ground}`);
      if (scheme !== 'light') assert.ok(contrast('#FFFFFF', ground) >= 11 && contrast(arcs, ground) >= 4.5, `${scheme} ${ground}`);
    }
  }
});

test('what stands in for a missing picture carries its initial in every theme, and has no teal in the silver one', () => {
  for (const [name, palette] of Object.entries(palettes)) {
    for (const stop of palette.sea) assert.ok(contrast(palette.seaInk, stop) >= 4.5, `${name} ${stop}`);
  }
  for (const stop of palettes.silver.sea) {
    const [red, green, blue] = [1, 3, 5].map(at => parseInt(stop.slice(at, at + 2), 16));
    assert.ok(Math.max(red, green, blue) - Math.min(red, green, blue) <= 16, stop);
  }
});
