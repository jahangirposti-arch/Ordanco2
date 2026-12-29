import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { transformSync } from '@babel/core';
import { keepFocusPlace } from '../desktop/bridge/focusPlace.js';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../desktop/bridge/domProps.js', import.meta.url), 'utf8');
const { code } = transformSync(source, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
const loaded = { exports: {} };
new Function('require', 'module', 'exports', code)(name => require(name.replace('/dist/', '/dist/cjs/')), loaded, loaded.exports);
const domProps = loaded.exports.default;
const { accessibilityProps } = require('react-native-web/dist/cjs/modules/forwardedProps');

test('what is hidden on a phone is out of reach of the keyboard on Windows too', () => {
  for (const hidden of [{ accessibilityElementsHidden: true }, { importantForAccessibility: 'no-hide-descendants' }]) {
    const page = domProps('div', { ...hidden, children: 'x' });
    assert.equal(page.inert, true);
    // Neither is a word that a page knows.
    assert.ok(!('accessibilityElementsHidden' in page) && !('importantForAccessibility' in page));
  }
  // The views of react-native-web only let through what is in this list.
  assert.ok(accessibilityProps.accessibilityElementsHidden && accessibilityProps.importantForAccessibility);
});

test('what is on screen is not touched, and says no word that a page does not know', () => {
  const page = domProps('div', { accessibilityElementsHidden: false, importantForAccessibility: 'auto', 'aria-label': 'Inicio' });
  assert.ok(!('inert' in page) && !('aria-hidden' in page) && !('tabIndex' in page));
  assert.equal(page['aria-label'], 'Inicio');
  assert.ok(!('accessibilityElementsHidden' in page) && !('importantForAccessibility' in page));
});

test('a control that is only not read can still be pressed, and the Tab key passes it by', () => {
  const onClick = () => {};
  const record = domProps('div', { accessibilityElementsHidden: true, onClick, tabIndex: 0 });
  assert.equal(record.onClick, onClick);
  assert.equal(record['aria-hidden'], true);
  assert.equal(record.tabIndex, -1);
  assert.ok(!('inert' in record));
});

test('what a control says of itself is still said', () => {
  const told = domProps('div', { role: 'button', accessibilityState: { selected: true, disabled: true, expanded: false } });
  assert.equal(told['aria-pressed'], true);
  assert.equal(told['aria-disabled'], true);
  assert.equal(told['aria-expanded'], false);
  const slider = domProps('div', { role: 'slider', accessibilityValue: { min: 0, max: 10, now: 4, text: 'cuatro' } });
  assert.deepEqual([slider['aria-valuemin'], slider['aria-valuemax'], slider['aria-valuenow'], slider['aria-valuetext']], [0, 10, 4, 'cuatro']);
});

/** As much of a page as the focus needs: pieces in others, some of them hidden, and one that has the focus. */
function fakePage(t) {
  let tell;
  const real = globalThis.MutationObserver;
  globalThis.MutationObserver = class { constructor(run) { tell = targets => run(targets.map(target => ({ target }))); } observe() {} disconnect() {} };
  t.after(() => { globalThis.MutationObserver = real; });
  const page = { activeElement: null, body: null };
  const piece = (parent, inert = false) => {
    const self = { parent, inert, isConnected: true,
      contains(other) { for (let at = other; at; at = at.parent) if (at === self) return true; return false; },
      closest() { for (let at = self; at; at = at.parent) if (at.inert) return at; return null; },
      focus(how) { page.activeElement = self; self.how = how; } };
    return self;
  };
  page.body = piece(null);
  page.activeElement = page.body;
  keepFocusPlace(/** @type {any} */ (page));
  const set = (...changes) => { for (const [target, inert] of changes) target.inert = inert; tell(changes.map(([target]) => target)); if (page.activeElement.closest()) page.activeElement = page.body; };
  return { page, piece, set };
}

test('going back gives the keyboard the card the page was opened from', t => {
  const { page, piece, set } = fakePage(t);
  const home = piece(page.body);
  const card = piece(home);
  const album = piece(page.body);
  const song = piece(album);
  card.focus();
  set([home, true]);
  assert.equal(page.activeElement, page.body);
  song.focus();
  // The page that goes and the one that comes back change at once.
  set([album, true], [home, false]);
  assert.equal(page.activeElement, card);
  assert.deepEqual(card.how, { preventScroll: true });
});

test('the keyboard is not taken from where it is, nor given to what is gone or still covered', t => {
  const { page, piece, set } = fakePage(t);
  const home = piece(page.body);
  const card = piece(home);
  const sidebar = piece(page.body);
  card.focus();
  set([home, true]);
  sidebar.focus();
  set([home, false]);
  assert.equal(page.activeElement, sidebar);
  card.focus();
  set([home, true]);
  card.isConnected = false;
  set([home, false]);
  assert.equal(page.activeElement, page.body);
  const tab = piece(page.body);
  const under = piece(tab);
  const inside = piece(under);
  inside.focus();
  set([tab, true], [under, true]);
  set([tab, false]);
  assert.equal(page.activeElement, page.body);
  set([under, false]);
  assert.equal(page.activeElement, inside);
});

test('a slider answers to the arrows with the steps it gives to the reader of a phone', t => {
  const done = [];
  const frames = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = draw => { draw(0); return 0; };
  t.after(() => { globalThis.requestAnimationFrame = frames; });
  const slider = (more = {}) => domProps('div', { accessibilityRole: 'adjustable', accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
    onAccessibilityAction: event => { done.push(event.nativeEvent.actionName); }, ...more });
  const press = (props, key, held = {}) => {
    const event = { key, ...held, currentTarget: { scrollIntoView: () => done.push('followed') }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
    props.onKeyDown?.(event);
    return event.defaultPrevented;
  };
  const volume = slider();
  assert.equal(String(volume.tabIndex), '0');
  assert.ok(!('accessibilityActions' in volume) && !('onAccessibilityAction' in volume));
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) assert.ok(press(volume, key));
  assert.deepEqual(done.splice(0), ['increment', 'increment', 'decrement', 'decrement']);
  // The rest of the keys are for the app, and so are the arrows with Ctrl or Shift.
  assert.ok(!press(volume, 'Enter') && !press(volume, 'ArrowUp', { ctrlKey: true }) && !press(volume, 'ArrowRight', { shiftKey: true }));
  assert.deepEqual(done, []);
  // What goes up and down a list goes where the arrow points, and the page goes with it.
  const handle = slider({ 'aria-orientation': 'vertical' });
  press(handle, 'ArrowDown');
  press(handle, 'ArrowUp');
  assert.deepEqual(done.splice(0), ['increment', 'followed', 'decrement', 'followed']);
  const off = slider({ accessibilityState: { disabled: true } });
  assert.ok(!press(off, 'ArrowRight') && String(off.tabIndex) !== '0');
  assert.ok(!('onKeyDown' in domProps('div', { accessibilityRole: 'button', accessibilityActions: [{ name: 'longpress' }], onAccessibilityAction: () => {} })));
});
