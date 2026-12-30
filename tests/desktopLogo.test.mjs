import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { basename } from 'node:path';
import test from 'node:test';

// Windows, as far as the icon is concerned: its windows, and its shortcuts by their path.
const system = { packaged: true, windows: [], links: new Map(), written: [] };
globalThis.ondarcoTestSystem = system;
const electron = `
const system = globalThis.ondarcoTestSystem;
export const app = { get isPackaged() { return system.packaged; }, getPath: name => 'C:/' + name };
export const BrowserWindow = { getAllWindows: () => system.windows };
export const shell = {
  readShortcutLink: path => { const link = system.links.get(path); if (!link) throw new Error('none'); return link; },
  writeShortcutLink: (path, operation, link) => { system.written.push([path, operation, link]); return true; },
};`;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return specifier === 'electron' ? { url: 'data:text/javascript,' + encodeURIComponent(electron), shortCircuit: true } : next(specifier, context);
  },
});
const { createLogo } = await import('../desktop/main/logo.js');
const { shortcuts } = await import('../desktop/main/settle.js');
hooks.deregister();

function start(logo = 'night') {
  const values = { logo };
  const seen = [];
  system.windows = [{ setIcon: path => seen.push(basename(path)) }];
  system.written = [];
  const kept = createLogo({ preferences: { get: name => values[name], set: changes => Object.assign(values, changes) }, folder: 'C:/app', changed: path => seen.push('clock ' + basename(path)) });
  return { logo: kept, values, seen };
}

test('the icon goes with the theme, and is only drawn again when it is another one', () => {
  system.links = new Map();
  const { logo, values, seen } = start();
  assert.equal(basename(logo.path()), 'icon.ico');
  logo.follow(false);
  assert.deepEqual(seen, []);
  logo.follow(true);
  assert.deepEqual(seen, ['icon-day.ico', 'clock icon-day.ico']);
  assert.equal(values.logo, 'day');
  logo.follow(true);
  assert.equal(seen.length, 2);
  logo.follow(false);
  assert.equal(basename(logo.path()), 'icon.ico');
  // The next time it opens with the one it had.
  assert.equal(basename(start('day').logo.path()), 'icon-day.ico');
  assert.equal(basename(start('other').logo.path()), 'icon.ico');
});

test('the shortcuts of the app change with it; the ones that were taken away and those of others do not', () => {
  const [menu, desktop] = shortcuts();
  const link = { target: process.execPath, cwd: 'C:/app', appUserModelId: 'fm.folio.listener', icon: 'C:/app/icon.ico', iconIndex: 0 };
  system.links = new Map([[menu, link], [desktop, { ...link, target: 'C:/other/program.exe' }]]);
  const { logo } = start();
  logo.follow(true);
  assert.equal(system.written.length, 1);
  const [path, operation, written] = system.written[0];
  assert.equal(path, menu);
  assert.equal(operation, 'update');
  assert.deepEqual({ ...written, icon: basename(written.icon) }, { ...link, icon: 'icon-day.ico' });
  // While it is tried out from its code there is nothing of its own to change.
  system.packaged = false;
  const other = start();
  other.logo.follow(true);
  assert.deepEqual(system.written, []);
  assert.equal(other.values.logo, 'day');
  system.packaged = true;
});

test('the icons of the phone are the same two: cream by day and teal at night', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const { ios, android } = JSON.parse(read('app.json')).expo;
  assert.equal(basename(ios.icon.light), 'icon-day.png');
  assert.equal(basename(ios.icon.dark), 'icon-dark.png');
  assert.equal(basename(android.adaptiveIcon.foregroundImage), 'icon-foreground-day.png');
  const { cream, teal } = Object.fromEntries([...read('src/theme/tokens.js').matchAll(/(cream|teal): '(#[0-9A-F]{6})'/g)].map(([, name, colour]) => [name, colour]));
  assert.equal(android.adaptiveIcon.backgroundColor, cream);
  assert.match(read('modules/folio-opening/android/src/main/res/values-night/colors.xml'), new RegExp(`name="iconBackground">${teal}<`));
});
