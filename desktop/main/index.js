import { join } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, net, protocol, safeStorage, screen, session, shell } from 'electron';
import { createDatabases } from './database.js';
import { createDisc, discPages, discPolicy } from './disc.js';
import { answerEmbed, embedOrigin, embedPage, embedScheme } from './embed.js';
import { createFiles, fileResponse } from './files.js';
import { createLogo } from './logo.js';
import { assetPath, origin, scheme } from './paths.js';
import { createPatience } from './patience.js';
import { createPreferences } from './preferences.js';
import { leavesHome, proxied, streamed } from './requests.js';
import { settle, startsWithWindows, setStartsWithWindows } from './settle.js';
import { createSync } from './sync.js';
import { createTaskbar } from './taskbar.js';

/**
 * Ondarco for Windows: the app of the phones, as it is, in a window. This process gives it what a phone would (files, a
 * database, the network, the keys of the keyboard) and keeps it by the clock, so that the music goes on with the window closed.
 */
const here = fileURLToPath(new URL('..', import.meta.url));
// What desktop/build.mjs prepares.
const web = join(here, 'build', 'web');
const linkScheme = 'ondarco:';
// The upper edge is a bar of the app too, with its keys (src/desk/DeskStrip.js).
const titleBar = 44;
// How long the app has to write down where it was when it is closed for good.
const farewell = 400;

// Another folder for its data, for trying things out without touching the library: only for the one that is not installed.
const elsewhere = app.isPackaged ? null : process.argv.find(value => value.startsWith('--data='))?.slice(7);
app.setName('Ondarco');
const place = elsewhere ?? join(app.getPath('appData'), 'Ondarco');
app.setPath('userData', place);
// What the browser inside the app keeps goes apart: it cleans its own folder, and some of the names there are the ones we use.
app.setPath('sessionData', join(place, 'browser'));
const library = join(place, 'library');
app.setAppUserModelId(app.isPackaged ? 'fm.folio.listener' : 'fm.folio.listener.dev');

protocol.registerSchemesAsPrivileged([{ scheme, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
// The music starts by itself when a song follows another: nobody presses anything then.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Many a computer has the animations of Windows off to go faster, and not because they disturb: in here it is for the app to say,
// in Ajustes, Accesibilidad.
app.commandLine.appendSwitch('force-prefers-no-reduced-motion');
app.commandLine.appendSwitch('enable-smooth-scrolling');

/** @type {BrowserWindow | null} */
let window = null;
let leaving = false;
/** @type {string | null} */
let pendingLink = null;

const preferences = createPreferences(join(place, 'window.json'));
const logo = createLogo({ preferences, folder: join(here, 'build'), changed: path => taskbar.setIcon(path) });
const files = createFiles(join(library, 'files'));
/** @type {ReturnType<typeof createDatabases>} */
let databases;
/** @type {ReturnType<typeof createTaskbar>} */
let taskbar;

/** @type {ReturnType<typeof createSync>} */
let sync;
/** @type {ReturnType<typeof createDisc>} */
let disc;
const reopening = createPatience([600, 3000, 15_000, 60_000], 5 * 60_000);
// Whether it was Modo sala that took the whole screen, and not the listener.
let widened = false;

/** What only this user, on this computer, can read again (DPAPI): the keys of the phones. */
const vault = {
  close: async text => (await safeStorage.encryptStringAsync(text)).toString('base64'),
  open: async closed => (await safeStorage.decryptStringAsync(Buffer.from(closed, 'base64'))).result,
};

const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const linkIn = values => values.find(value => value.startsWith(linkScheme)) ?? null;
const send = (channel, ...values) => { if (window && !window.isDestroyed()) window.webContents.send(channel, ...values); };

function show() {
  if (!window) { openWindow(true); return; }
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function openLink(link) {
  if (!link) return;
  pendingLink = link;
  send('link', link);
}

async function quit() {
  if (leaving) return;
  leaving = true;
  // A page that is hidden writes down the song, the second and what was heard, as an app that leaves the screen.
  if (window && !window.isDestroyed()) {
    keepPlace();
    window.hide();
  }
  await new Promise(resolve => setTimeout(resolve, farewell));
  app.quit();
}

/** Out of the screen and out of the taskbar: the music goes on, and the icon by the clock brings the window back. The first time, it says so. */
function putAway() {
  window?.hide();
  if (preferences.get('toldOfTray')) return;
  preferences.set({ toldOfTray: true });
  taskbar.tell('Ondarco sigue abierto', 'La música no se para. Está junto al reloj: desde su icono puedes volver a abrir la ventana o salir.');
}

function keepPlace() {
  if (!window || window.isDestroyed() || window.isMinimized()) return;
  preferences.set({ bounds: window.getNormalBounds(), maximized: window.isMaximized() });
}

/** Where the window was, if that place still is on a screen; otherwise, a size that suits this one. */
function firstBounds() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const usual = { width: Math.min(1600, Math.round(width * .88)), height: Math.min(980, Math.round(height * .92)) };
  const bounds = preferences.get('bounds');
  if (!bounds || !(bounds.width > 0)) return usual;
  const { workArea } = screen.getDisplayMatching(bounds);
  const seen = bounds.x < workArea.x + workArea.width - 80 && bounds.x + bounds.width > workArea.x + 80 && bounds.y >= workArea.y - 8 && bounds.y < workArea.y + workArea.height - 80;
  return seen ? bounds : { width: Math.min(bounds.width, workArea.width), height: Math.min(bounds.height, workArea.height) };
}

function openWindow(visible) {
  window = new BrowserWindow({
    ...firstBounds(), minWidth: 420, minHeight: 560, show: false, title: 'Ondarco', icon: logo.path(), backgroundColor: preferences.get('paper'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#F6F2EB', height: titleBar }, autoHideMenuBar: true,
    // Opened with the session, it knows it is not seen, and draws nothing until it is.
    paintWhenInitiallyHidden: visible,
    webPreferences: { preload: join(here, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false,
      additionalArguments: ['--title-bar=' + titleBar] },
  });
  const { webContents } = window;
  if (preferences.get('maximized') && visible) window.maximize();
  if (visible) window.once('ready-to-show', () => window?.show());
  else if (preferences.get('maximized')) window.once('show', () => window?.maximize());

  // The app has one page. What it opens elsewhere are links, which belong to the browser of the listener.
  const away = url => { if (/^https:\/\//.test(url)) shell.openExternal(url).catch(() => {}); };
  webContents.setWindowOpenHandler(({ url }) => { away(url); return { action: 'deny' }; });
  webContents.on('will-navigate', (event, url) => { if (!url.startsWith(origin + '/')) { event.preventDefault(); away(url); } });
  webContents.on('will-attach-webview', event => event.preventDefault());
  webContents.on('context-menu', (_, { isEditable, editFlags, selectionText }) => {
    if (!isEditable && !selectionText) return;
    Menu.buildFromTemplate([
      ...(isEditable ? [{ label: 'Cortar', role: 'cut', enabled: editFlags.canCut }] : []), { label: 'Copiar', role: 'copy', enabled: editFlags.canCopy },
      ...(isEditable ? [{ label: 'Pegar', role: 'paste', enabled: editFlags.canPaste }, { type: 'separator' }, { label: 'Seleccionar todo', role: 'selectAll' }] : []),
    ].map(item => /** @type {Electron.MenuItemConstructorOptions} */ (item))).popup();
  });
  webContents.on('did-start-loading', () => sync.reset());
  // A page that breaks is opened again: the song and the second it was at are kept. One that breaks each time is given longer.
  webContents.on('render-process-gone', (_, { reason }) => { if (!leaving && reason !== 'clean-exit') setTimeout(() => window?.reload(), reopening()); });
  window.on('app-command', (_, command) => {
    if (command === 'browser-backward') send('command', 'back');
    else if (command === 'browser-forward') send('command', 'onward');
  });
  window.on('close', event => {
    if (leaving) return;
    event.preventDefault();
    keepPlace();
    if (preferences.get('keepRunning')) putAway();
    else quit();
  });
  window.on('resized', keepPlace);
  window.on('moved', keepPlace);
  window.on('maximize', keepPlace);
  window.on('unmaximize', keepPlace);
  // The window and the record that floats are the same thing in two shapes: one comes when the other goes.
  window.on('show', () => {
    taskbar.refresh();
    disc.close();
  });
  // Minimized it does not stay in the taskbar: it goes by the clock, or leaves the record in its place, which puts it away once it is there.
  window.on('minimize', () => {
    if (preferences.get('discOnMinimize') && taskbar.sounding()) disc.open();
    else putAway();
  });
  window.on('closed', () => { window = null; });
  window.loadURL(origin + '/');
}

/** The page can only load what is its own, and pictures; the rest of the network it asks for through `proxied` and `streamed`. */
const policy = ["default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' https: data: blob:",
  "media-src 'self' https: blob: data:", "font-src 'self' data:", "connect-src 'self' data: blob:", "worker-src 'self' blob:", 'frame-src ' + embedOrigin,
  "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');

async function answer(request) {
  const { host, pathname } = new URL(request.url);
  if (host === 'disc') {
    const page = assetPath(discPages, pathname);
    return page ? fileResponse(page, request, { 'Content-Security-Policy': discPolicy, 'Cache-Control': 'no-cache' }) : new Response(null, { status: 404 });
  }
  if (host !== 'ondarco') return new Response(null, { status: 404 });
  const network = (input, init) => net.fetch(input, { bypassCustomProtocolHandlers: true, ...init });
  try {
    if (pathname === '/net') return await proxied(request, network);
    if (pathname === '/stream') return await streamed(request, network);
    if (pathname.startsWith('/files/')) return await files.respond(request);
  } catch {
    // The page hears of it as of a network that does not answer.
    return request.signal?.aborted ? new Response(null, { status: 499 }) : Response.error();
  }
  const path = assetPath(web, pathname);
  if (!path) return new Response(null, { status: 404 });
  const html = pathname === '/' || pathname.endsWith('.html');
  return fileResponse(path, request, html ? { 'Content-Security-Policy': policy, 'Cache-Control': 'no-cache' } : { 'Cache-Control': 'max-age=31536000, immutable' });
}

/** Answers the window, and only the page of the app in it. */
function handle(channel, run) {
  ipcMain.handle(channel, (event, ...values) => {
    if (!event.senderFrame?.url.startsWith(origin + '/')) throw new Error('No');
    return run(...values);
  });
}

function localAddress() {
  const found = Object.values(networkInterfaces()).flat().find(entry => entry && entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.'));
  return found?.address ?? '0.0.0.0';
}

const filters = {
  audio: [{ name: 'Música', extensions: ['mp3', 'm4a', 'aac', 'wav', 'flac'] }],
  image: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
  text: [{ name: 'Listas de canciones', extensions: ['csv', 'txt', 'm3u', 'm3u8'] }, { name: 'Todos los archivos', extensions: ['*'] }],
  backup: [{ name: 'Copia de Ondarco', extensions: ['json'] }, { name: 'Todos los archivos', extensions: ['*'] }],
};
const inWindow = (open, options) => (window && window.isVisible() ? open.call(dialog, window, options) : open.call(dialog, options));

function answerWindow() {
  for (const [name, run] of Object.entries(files.calls)) handle('files:' + name, run);
  for (const [name, run] of Object.entries(databases.calls)) handle('database:' + name, run);
  for (const [name, run] of Object.entries(databases.storage)) handle('storage:' + name, run);
  for (const [name, run] of Object.entries(sync.calls)) handle('sync:' + name, run);
  for (const [name, run] of Object.entries(disc.calls)) handle('disc:' + name, run);
  handle('address', localAddress);
  handle('embed', (html, base) => embedPage(html, base));
  // The path is put by the preload, from the file itself: the page does not know of any.
  handle('take', files.take);
  handle('pickFolder', async () => {
    const { canceled, filePaths } = await inWindow(dialog.showOpenDialog, { properties: ['openDirectory'] });
    return canceled ? null : files.take(filePaths[0]);
  });
  handle('pick', async (kind, multiple) => {
    const { canceled, filePaths } = await inWindow(dialog.showOpenDialog, { filters: filters[kind] ?? filters.backup,
      properties: multiple ? ['openFile', 'multiSelections'] : ['openFile'] });
    return canceled ? [] : Promise.all(filePaths.map(files.remember));
  });
  handle('saveAs', async (uri, name) => {
    const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1] ?? 'png';
    const folder = app.getPath(extension === 'json' ? 'documents' : 'pictures');
    const { canceled, filePath } = await inWindow(dialog.showSaveDialog, { defaultPath: join(folder, name), filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
    if (canceled || !filePath) return false;
    const { copyFile } = await import('node:fs/promises');
    await copyFile(files.pathOf(uri), filePath);
    return true;
  });
  handle('copyText', text => clipboard.writeText(String(text)));
  handle('copyImage', uri => {
    const image = nativeImage.createFromPath(files.pathOf(uri));
    if (image.isEmpty()) throw new Error('No se pudo leer la imagen.');
    clipboard.writeImage(image);
  });
  handle('nowPlaying', state => taskbar.update(state));
  handle('appearance', ({ ink, paper, day }) => {
    logo.follow(Boolean(day));
    if (!isColour(ink) || !isColour(paper)) return;
    window?.setTitleBarOverlay({ color: '#00000000', symbolColor: ink, height: titleBar });
    // What is seen of the window before the page: the next time it opens in this colour.
    window?.setBackgroundColor(paper);
    if (paper !== preferences.get('paper')) preferences.set({ paper });
  });
  handle('fullScreen', on => {
    const next = on ?? !window?.isFullScreen();
    window?.setFullScreen(next);
    return next;
  });
  handle('room', on => {
    if (!window || Boolean(on) === widened) return;
    if (on && window.isFullScreen()) return;
    widened = Boolean(on);
    window.setFullScreen(widened);
  });
  handle('firstLink', () => {
    const link = pendingLink;
    pendingLink = null;
    return link;
  });
  handle('options', () => ({ startsWithWindows: startsWithWindows(), keepRunning: preferences.get('keepRunning'), discOnMinimize: preferences.get('discOnMinimize'), installed: app.isPackaged }));
  handle('setOption', (name, on) => {
    if (name === 'startsWithWindows') setStartsWithWindows(Boolean(on));
    else if (name === 'keepRunning' || name === 'discOnMinimize') preferences.set({ [name]: Boolean(on) });
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_, argv) => {
    if (argv.includes('--quit')) { quit(); return; }
    openLink(linkIn(argv));
    if (!argv.includes('--hidden')) show();
  });
  app.on('window-all-closed', () => { if (leaving) app.quit(); });
  app.on('before-quit', event => {
    if (leaving) return;
    event.preventDefault();
    quit();
  });
  app.on('will-quit', () => databases?.closeAll());
  app.whenReady().then(() => {
    // Nobody is there to be asked to leave.
    if (process.argv.includes('--quit')) { leaving = true; app.quit(); return; }
    Menu.setApplicationMenu(null);
    databases = createDatabases(join(library, 'databases'));
    // The one for trying things out is only seen from this computer: nobody has to be asked to let it through.
    sync = createSync({ preferences, vault, root: join(library, 'files'), send, address: app.isPackaged ? '0.0.0.0' : '127.0.0.1' });
    sync.start();
    disc = createDisc({ preferences, logo, send, show, window: () => window });
    taskbar = createTaskbar({ logo, window: () => window, show, quit, send: command => send('command', command), openDisc: disc.open });
    protocol.handle(scheme, answer);
    protocol.handle(embedScheme, answerEmbed);
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, ({ url }, decide) => decide({ cancel: !leavesHome(url) }));
    // All the app asks of the computer: the whole screen, that it does not turn off while the lyrics are read, the camera, to read a code,
    // and where the music comes out. Only its own page can ask for the last two, and nobody for the microphone.
    const allowed = permission => permission === 'fullscreen' || permission === 'screen-wake-lock';
    const own = address => typeof address === 'string' && (address === origin || address.startsWith(origin + '/'));
    session.defaultSession.setPermissionRequestHandler((_, permission, allow, details) => {
      const { requestingUrl, mediaTypes } = /** @type {Electron.MediaAccessPermissionRequest} */ (details);
      const seen = permission === 'media' && Boolean(mediaTypes?.length) && mediaTypes?.every(type => type === 'video');
      allow(allowed(permission) || (own(requestingUrl) && (seen || permission === 'speaker-selection')));
    });
    // What is only checked: the names of the outputs are told along with those of the microphones.
    session.defaultSession.setPermissionCheckHandler((_, permission, address) => allowed(permission) || (own(address) && (permission === 'media' || permission === 'speaker-selection')));
    answerWindow();
    pendingLink = linkIn(process.argv);
    settle(preferences, logo.path(), process.argv.includes('--fresh'));
    openWindow(!process.argv.includes('--hidden'));
  });
}
