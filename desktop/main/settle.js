import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, shell } from 'electron';

const inBackground = ['--hidden'];

export const startsWithWindows = () => app.isPackaged && app.getLoginItemSettings({ path: process.execPath, args: inBackground }).openAtLogin;

/** Whether Windows opens the app with the session: by the clock, without its window. */
export function setStartsWithWindows(on) {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: inBackground });
}

export const shortcuts = () => [
  join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Ondarco.lnk'),
  join(app.getPath('desktop'), 'Ondarco.lnk'),
];

/**
 * What the app does the first time it is opened after being installed: it puts its shortcuts, asks Windows to open it with the
 * session and takes the links of its playlists (ondarco://). It does it once: who takes one of them away does not find it back.
 * `again` is for when it was taken off the computer and comes back to a library that was already here (install.mjs).
 */
export function settle(preferences, icon, again = false) {
  if (!app.isPackaged) return;
  app.setAsDefaultProtocolClient('ondarco');
  if (preferences.get('settled') && !again) return;
  for (const path of shortcuts()) {
    mkdirSync(dirname(path), { recursive: true });
    shell.writeShortcutLink(path, existsSync(path) ? 'replace' : 'create', { target: process.execPath, cwd: dirname(process.execPath), description: 'Tu música, en Ondarco',
      icon, iconIndex: 0, appUserModelId: 'fm.folio.listener' });
  }
  setStartsWithWindows(true);
  // Whoever has just installed it has yet to hear where it goes when its window is closed.
  preferences.set({ settled: true, toldOfTray: false });
}
