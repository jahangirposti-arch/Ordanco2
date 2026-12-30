import { basename, join } from 'node:path';
import { app, BrowserWindow, shell } from 'electron';
import { shortcuts } from './settle.js';

// What desktop/build.mjs draws: the logo cream on teal, and the other way round for the light theme.
const files = { night: 'icon.ico', day: 'icon-day.ico' };

/**
 * The icon of the app on this computer, which goes with the theme that is chosen in it: on its windows, by the clock (`changed` tells who
 * draws it there) and on its shortcuts, those of the desktop, the Start menu and the taskbar. The one inside the program is always the same.
 * It opens with the one it had, and a shortcut that somebody took away stays away.
 * @param {{ preferences: { get: (name: string) => any, set: (changes: object) => void }, folder: string, changed: (path: string) => void }} options
 */
export function createLogo({ preferences, folder, changed }) {
  const path = () => join(folder, files[preferences.get('logo')] ?? files.night);

  /** Only what is a shortcut to this program, and nothing of it but its icon. */
  function dress(shortcut) {
    try {
      const link = shell.readShortcutLink(shortcut);
      if (basename(link.target).toLowerCase() === basename(process.execPath).toLowerCase()) shell.writeShortcutLink(shortcut, 'update', { ...link, icon: path(), iconIndex: 0 });
    } catch {
      // There is none there.
    }
  }

  return {
    path,
    /** @param {boolean} day whether the app is light now */
    follow(day) {
      const logo = day ? 'day' : 'night';
      if (logo === preferences.get('logo')) return;
      preferences.set({ logo });
      for (const window of BrowserWindow.getAllWindows()) window.setIcon(path());
      changed(path());
      // The one that is not installed has none of its own.
      if (app.isPackaged) for (const shortcut of [...shortcuts(), pinned()]) dress(shortcut);
    },
  };
}

/** The one Windows keeps for a program that somebody has pinned to the taskbar. */
const pinned = () => join(app.getPath('appData'), 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', 'Ondarco.lnk');
