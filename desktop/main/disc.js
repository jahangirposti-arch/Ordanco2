import { fileURLToPath } from 'node:url';
import { BrowserWindow, ipcMain, Menu, screen } from 'electron';
import { circle, settled } from './disc/shape.js';

/** Where its page comes from: a place of its own, apart from the one of the app. */
const discOrigin = 'app://disc';
export const discPages = fileURLToPath(new URL('./disc', import.meta.url));
export const discPolicy = ["default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' app: https: data:", "base-uri 'none'", "form-action 'none'"].join('; ');

const sizes = { small: 188, medium: 244, large: 328 };
const names = { small: 'Pequeño', medium: 'Mediano', large: 'Grande' };
// From the corner of the screen, the first time.
const margin = 18;
const silent = { title: '', artist: '', playing: false };

/**
 * The record that floats over the other programs in place of the window: a round window of its own, with nothing of the app in it.
 * The page of the app tells it what sounds (src/desk/DiscLink.js), and it asks that page for what is pressed on it. `send` tells
 * the page something and `show` brings the window back.
 */
export function createDisc({ preferences, iconPath, send, show, window }) {
  /** @type {BrowserWindow | null} */
  let disc = null;
  /** @type {any} */
  let state = silent;
  let time = null;
  let held = null;
  const kept = () => preferences.get('disc');
  const sideOf = () => sizes[kept().size] ?? sizes.medium;
  const tell = (channel, value) => { if (disc && !disc.isDestroyed()) disc.webContents.send(channel, value); };

  /** Where it was, if that place still is on a screen; the first time, in the corner by the clock. */
  function firstPlace(size) {
    const { x, y } = kept();
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      const { workArea } = screen.getPrimaryDisplay();
      return { x: workArea.x + workArea.width - size - margin, y: workArea.y + workArea.height - size - margin };
    }
    return settled({ x, y }, size, screen.getDisplayMatching({ x, y, width: size, height: size }).workArea);
  }

  function open() {
    if (disc) { disc.show(); return; }
    const size = sideOf();
    const { onTop } = kept();
    disc = new BrowserWindow({
      ...firstPlace(size), width: size, height: size, show: false, frame: false, transparent: true, backgroundColor: '#00000000', thickFrame: false, hasShadow: false, roundedCorners: false,
      resizable: false, minimizable: false, maximizable: false, fullscreenable: false, title: 'Ondarco', icon: iconPath,
      // Over everything it needs no place in the taskbar: the icon of the app brings the window back.
      alwaysOnTop: onTop, skipTaskbar: onTop,
      webPreferences: { preload: fileURLToPath(new URL('./disc/preload.cjs', import.meta.url)), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    });
    disc.setShape(circle(size));
    disc.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    disc.webContents.on('will-navigate', event => event.preventDefault());
    disc.once('ready-to-show', () => {
      disc?.show();
      const app = window();
      if (app?.isFullScreen()) app.setFullScreen(false);
      app?.hide();
    });
    disc.on('closed', () => {
      disc = null;
      held = null;
      send('disc:open', false);
    });
    disc.loadURL(discOrigin + '/');
    send('disc:open', true);
  }

  const close = () => { if (disc && !disc.isDestroyed()) disc.destroy(); };

  function resize(name) {
    preferences.set({ disc: { ...kept(), size: name } });
    if (!disc) return;
    const size = sideOf();
    const { x, y, width } = disc.getBounds();
    // It grows from its middle.
    const place = settled({ x: x + (width - size) / 2, y: y + (width - size) / 2 }, size, screen.getDisplayMatching(disc.getBounds()).workArea);
    disc.setShape([]);
    disc.setBounds({ ...place, width: size, height: size });
    disc.setShape(circle(size));
    preferences.set({ disc: { ...kept(), ...place } });
  }

  function options() {
    const { title, playing, canSkip, saved, canSave } = state;
    const { size: now, onTop } = kept();
    Menu.buildFromTemplate([
      { label: playing ? 'Pausar' : 'Reproducir', enabled: Boolean(title), click: () => send('command', 'toggle') },
      { label: 'Siguiente', enabled: Boolean(canSkip), click: () => send('command', 'next') },
      { label: 'Anterior', enabled: Boolean(title), click: () => send('command', 'previous') },
      { label: saved ? 'Quitar de favoritos' : 'Añadir a favoritos', enabled: Boolean(canSave), click: () => send('command', 'favorite') },
      { type: 'separator' },
      { label: 'Tamaño', submenu: Object.entries(names).map(([name, label]) => ({ label, type: /** @type {'radio'} */ ('radio'), checked: name === now, click: () => resize(name) })) },
      { label: 'Siempre encima', type: 'checkbox', checked: onTop, click: () => {
        preferences.set({ disc: { ...kept(), onTop: !onTop } });
        disc?.setAlwaysOnTop(!onTop);
        disc?.setSkipTaskbar(!onTop);
      } },
      { type: 'separator' },
      { label: 'Volver a la ventana', click: show },
      { label: 'Esconder el disco', click: close },
    ]).popup({ window: disc ?? undefined });
  }

  const asked = {
    toggle: () => send('command', 'toggle'), next: () => send('command', 'next'), previous: () => send('command', 'previous'),
    favorite: () => send('command', 'favorite'), mute: () => send('command', 'mute'),
    seek: share => send('disc:ask', 'seek', Number(share)), volume: value => send('disc:ask', 'volume', Number(value)), jump: seconds => send('disc:ask', 'jump', Number(seconds)),
    window: show, options, close,
    // It goes with the pointer: where that is, Windows knows better than the page, which is what moves.
    grab: () => {
      const { x, y } = screen.getCursorScreenPoint();
      const bounds = disc.getBounds();
      held = { x: x - bounds.x, y: y - bounds.y };
    },
    move: () => {
      if (!held) return;
      const { x, y } = screen.getCursorScreenPoint();
      const size = sideOf();
      // With its size every time: between two screens of another scale Windows would give it another one.
      disc.setBounds({ x: x - held.x, y: y - held.y, width: size, height: size });
    },
    drop: () => {
      if (!held) return;
      held = null;
      const size = sideOf();
      const bounds = disc.getBounds();
      const place = settled(bounds, size, screen.getDisplayMatching(bounds).workArea);
      disc.setBounds({ ...place, width: size, height: size });
      preferences.set({ disc: { ...kept(), ...place } });
    },
  };
  ipcMain.on('disc', (event, what, value) => { if (disc && event.sender === disc.webContents && Object.hasOwn(asked, what)) asked[what](value); });
  ipcMain.handle('disc:now', event => (disc && event.sender === disc.webContents ? { state, time } : null));

  return {
    open, close,
    isOpen: () => disc !== null,
    /** What the page of the app says of what sounds, and of where it is. */
    calls: {
      open, close, isOpen: () => disc !== null,
      tell: next => { state = next ?? silent; tell('state', state); },
      time: next => { time = next; tell('time', time); },
    },
  };
}
