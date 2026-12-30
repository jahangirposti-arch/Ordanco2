import { app, Menu, nativeImage, nativeTheme, Notification, Tray } from 'electron';
import { glyph } from './glyphs.js';

const quiet = { title: '', artist: '', playing: false, canSkip: false };

/** What shows of the app outside its window: the icon by the clock, with its menu, and the buttons under its picture in the taskbar. */
export function createTaskbar({ logo, window, show, quit, send, openDisc }) {
  let state = quiet;
  const tray = new Tray(nativeImage.createFromPath(logo.path()));

  function buttons() {
    const target = window();
    if (!target || target.isDestroyed()) return;
    const dark = nativeTheme.shouldUseDarkColorsForSystemIntegratedUI ?? nativeTheme.shouldUseDarkColors;
    const flags = state.title ? [] : ['disabled'];
    target.setThumbarButtons([
      { tooltip: 'Anterior', icon: glyph('previous', dark), flags, click: () => send('previous') },
      { tooltip: state.playing ? 'Pausar' : 'Reproducir', icon: glyph(state.playing ? 'pause' : 'play', dark), flags, click: () => send('toggle') },
      { tooltip: 'Siguiente', icon: glyph('next', dark), flags: state.canSkip ? [] : ['disabled'], click: () => send('next') },
    ]);
  }

  function refresh() {
    const { title, artist, playing, canSkip } = state;
    const song = [title, artist].filter(Boolean).join(' — ');
    // Windows shows 127 letters.
    tray.setToolTip((song || 'Ondarco').slice(0, 127));
    tray.setContextMenu(Menu.buildFromTemplate([
      ...(song ? [{ label: song.length > 60 ? song.slice(0, 59) + '…' : song, enabled: false }] : []),
      { label: playing ? 'Pausar' : 'Reproducir', enabled: Boolean(title), click: () => send('toggle') },
      { label: 'Siguiente', enabled: canSkip, click: () => send('next') },
      { label: 'Anterior', enabled: Boolean(title), click: () => send('previous') },
      { type: 'separator' },
      { label: 'Disco flotante', enabled: Boolean(title), click: openDisc },
      { label: 'Modo sala', enabled: Boolean(title), click: () => { show(); send('room'); } },
      { type: 'separator' },
      { label: 'Abrir Ondarco', click: show },
      { label: 'Salir', click: quit },
    ]));
    const target = window();
    if (target && !target.isDestroyed()) target.setTitle(song || 'Ondarco');
    buttons();
  }
  tray.on('click', show);
  nativeTheme.on('updated', buttons);
  refresh();

  return {
    refresh: buttons,
    setIcon: path => tray.setImage(nativeImage.createFromPath(path)),
    sounding: () => Boolean(state.title),
    /** What plays, as the window tells it. */
    update(next) {
      const { title = '', artist = '', playing = false, canSkip = false } = next ?? {};
      if (title === state.title && artist === state.artist && playing === state.playing && canSkip === state.canSkip) return;
      state = { title: String(title), artist: String(artist), playing: Boolean(playing), canSkip: Boolean(canSkip) };
      refresh();
    },
    tell(title, body) {
      // For whoever tells something Windows wants a shortcut in its menu, and Electron puts one: with its own name and logo
      // when the app is run from its code.
      if (!app.isPackaged || !Notification.isSupported()) return;
      const notice = new Notification({ title, body, icon: logo.path(), silent: true });
      notice.on('click', show);
      notice.show();
    },
  };
}
