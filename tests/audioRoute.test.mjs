import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { audioRoute, createRouteStore, routeLabel } from '../src/playback/audioRoute.js';

const kindOf = (type, name) => audioRoute({ type, name })?.kind ?? null;

test('each output of the system is told by its port and, over Bluetooth, by its name', () => {
  assert.equal(kindOf('Speaker', 'Altavoz'), 'phone');
  assert.equal(kindOf('Headphones', 'Auriculares'), 'headphones');
  assert.equal(kindOf('CarAudio', 'CarPlay'), 'car');
  assert.equal(kindOf('HDMIOutput', 'LG'), 'tv');
  const bluetooth = {
    airpods: ['AirPods Pro de Ana', 'Ana’s AirPods', 'AIRPODS'],
    headphones: ['AirPods Max', 'Airpods  max de Ana', 'WH-1000XM5', 'Beats Studio Pro', 'Galaxy Buds2', 'JBL Tune 520BT', 'Bose QC45', 'Auriculares', 'Carlos', 'Fordham', ''],
    car: ['BMW 12345', 'Audi MMI 7381', 'SEAT_BT', 'My Volkswagen', 'Citroën C3', 'Mi coche', 'Toyota Touch', 'TESLA MODEL 3', 'CAR-BT', 'MB Bluetooth 4411'],
    speaker: ['JBL Flip 6', 'HomePod mini', 'Altavoz del baño', 'Sonos Roam', 'MEGABOOM 3', 'Echo Dot-4F2', 'EMBERTON II'],
    tv: ['Samsung TV', 'BRAVIA 4K'],
  };
  for (const [kind, names] of Object.entries(bluetooth)) for (const name of names) assert.equal(kindOf('BluetoothA2DPOutput', name), kind, name || '(sin nombre)');
  assert.equal(kindOf('AirPlay', 'Salón'), 'speaker');
  assert.equal(kindOf('AirPlay', 'Apple TV del salón'), 'tv');
  assert.equal(kindOf('SomethingNew', 'X'), null);
  assert.equal(audioRoute(null), null);
});

test('the button says what it sounds through', () => {
  assert.equal(routeLabel(null), 'Salida de audio');
  assert.equal(routeLabel({ kind: 'phone', name: 'Altavoz' }), 'Salida de audio: este teléfono');
  assert.equal(routeLabel({ kind: 'airpods', name: 'AirPods de Ana' }), 'Salida de audio: AirPods de Ana');
  assert.equal(routeLabel({ kind: 'car', name: '' }), 'Salida de audio: coche');
});

test('the icon follows the output while it is on screen, and catches up when it comes back', () => {
  let port = { type: 'Speaker', name: 'Altavoz' };
  const listeners = new Set();
  let asked = 0;
  const store = createRouteStore({ getRoute: () => { asked++; return port; }, addListener: (_, listener) => { listeners.add(listener); return { remove: () => listeners.delete(listener) }; } });
  const change = next => { port = next; for (const listener of listeners) listener(next); };
  assert.equal(asked, 0, 'nothing is asked as the app starts');
  assert.equal(store.get().kind, 'phone');
  store.get();
  assert.equal(asked, 1);
  let told = 0;
  const first = store.subscribe(() => told++);
  const second = store.subscribe(() => {});
  assert.equal(listeners.size, 1);
  change({ type: 'BluetoothA2DPOutput', name: 'AirPods' });
  assert.equal(store.get().kind, 'airpods');
  // The same output again is not news, and gives the same object: nothing is drawn again.
  const before = store.get();
  change({ type: 'BluetoothA2DPOutput', name: 'AirPods' });
  assert.equal(store.get(), before);
  assert.equal(told, 1);
  first();
  second();
  assert.equal(listeners.size, 0);
  port = { type: 'CarAudio', name: 'CarPlay' };
  store.subscribe(() => {});
  assert.equal(store.get().kind, 'car');
});

test('without a native module that can tell, it is the speaker of always and nothing fails', () => {
  for (const native of [null, undefined, {}, { addListener: () => { throw new Error('no'); } }]) {
    const store = createRouteStore(native);
    assert.equal(store.tells, false);
    assert.equal(store.get(), null);
    store.subscribe(() => {})();
  }
  const broken = createRouteStore({ getRoute: () => { throw new Error('no session'); } });
  assert.equal(broken.get(), null);
});

test('the native modules speak the words of the app', () => {
  const read = path => readFileSync(new URL('../modules/folio-audio-route/' + path, import.meta.url), 'utf8');
  const android = 'android/src/main/java/fm/folio/audioroute/';
  const swift = read('ios/FolioAudioRouteModule.swift');
  const kotlin = read(android + 'FolioAudioRouteModule.kt');
  const kinds = [...swift.matchAll(/case \.\w+: return "(\w+)"/g), ...kotlin.matchAll(/-> "(\w+)"/g)].map(match => match[1]);
  assert.ok(kinds.length > 15);
  for (const type of kinds) assert.ok(audioRoute({ type, name: '' }), type + ' has no icon');
  for (const source of [swift, kotlin]) {
    for (const name of ['getRoute', 'getVolume', 'onRouteChange', 'supportsSystemVolume', 'supportsOutputPicker', 'onVolume', 'setVolume']) assert.ok(source.includes(`"${name}"`), name);
  }
  assert.match(swift, /class FolioVolumeView: ExpoView/);
  assert.match(read(android + 'FolioVolumeView.kt'), /class FolioVolumeView\(/);
  // An iPhone with no output at all says so with empty words.
  assert.equal(audioRoute({ type: '', name: '' }), null);
});
