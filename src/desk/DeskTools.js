import React, { useEffect, useEffectEvent } from 'react';
import { windows } from '../app/windows.js';
import { albumOf } from '../catalog/collectionSongs.js';
import { isPrivateSession } from '../library/listeningLibrary.js';
import { mayHaveLyrics } from '../playback/lyricLines.js';
import { playbackSeconds } from '../playback/usePlaybackTime.js';
import { readCode } from './codes.js';
import { CommandPalette } from './CommandPalette.js';
import { deskStore, useDesk } from './deskStore.js';
import { DiscLink } from './DiscLink.js';
import { firstLink, listName, sortDropped } from './dropped.js';
import { useDrops } from './drops.js';
import { DropSheet } from './DropSheet.js';
import { musicLink } from './links.js';
import { OutputSheet } from './OutputSheet.js';
import { stepRow } from './rowKeys.js';
import { ScanSheet } from './ScanSheet.js';
import { ShortcutSheet } from './ShortcutSheet.js';
import { watchSongs } from './songDrag.js';
import { closeStage, openStage, useStage } from './stage.js';

const isField = node => node instanceof HTMLElement && (node.matches('input, textarea') || node.isContentEditable);
const asking = () => document.querySelector('[aria-modal="true"]') !== null;
// What has a use of its own for the arrows.
const ownArrows = '[role="slider"], [role="adjustable"], [role="spinbutton"], iframe';
const isPicture = file => file.type.startsWith('image/');
const listPrefix = 'playlist:';
const listIn = to => (to?.startsWith(listPrefix) ? to.slice(listPrefix.length) : null);

/** The arrows to the sides in a menu that is open: into what one of its options holds, and back. */
function turnMenu(into) {
  const at = into ? document.activeElement : document.querySelector('[role="menu"] [data-menuback]');
  if (!(at instanceof HTMLElement) || !at.matches(into ? '[data-menuopens]' : '[data-menuback]')) return false;
  document.documentElement.dataset.tabbing = '';
  at.click();
  return true;
}

/** The arrows in a menu that is open, which Intro then chooses from. */
function stepMenu(delta) {
  const items = [...document.querySelectorAll('[role="menu"] [role="menuitem"]:not([aria-disabled="true"])')];
  if (!items.length) return false;
  const at = items.indexOf(/** @type {Element} */ (document.activeElement));
  document.documentElement.dataset.tabbing = '';
  /** @type {HTMLElement} */ (items[at < 0 ? (delta > 0 ? 0 : items.length - 1) : (at + delta + items.length) % items.length]).focus();
  return true;
}

/**
 * What opens over the window of a computer (stage.js), what is done in it with the mouse and the arrows, and what comes into it
 * from outside: links that are pasted, files that are let go. `sound` moves the volume, `picked` are the songs chosen, and `does` is
 * what only the app can do: `goTo` a section, `turn` a page of what sounds, `uncover` the page when the player is over it, and
 * so on (Listener).
 */
export function DeskTools({ audio, sound, picked, library, tracksById, nav, saved, editable, does }) {
  const stage = useStage();
  const { folded, click } = useDesk();
  const { track, session, status, sleep } = audio;
  const listCalled = id => library.lists.find(list => list.id === id)?.title;

  /** Of a link or a code, wherever it comes from. Says whether it was one. */
  const take = text => {
    const link = musicLink(text);
    if (!link) return false;
    if (link.kind === 'song') does.playVideo(link.id);
    else does.offer(link.text);
    return true;
  };
  const askFor = text => { if (text && !take(text) && text.length <= 160) openStage('commands', { text: text.replace(/\s+/g, ' ') }); };
  /** What a code says: a song sounds, and a playlist is offered; of anything else it is told what it is. */
  const openCode = text => { if (!take(text)) does.code(text); };
  const readPicture = file => {
    readCode(file).catch(() => null).then(text => {
      if (text) openCode(text);
      else does.tell('En esa imagen no se ve ningún código QR.');
    });
  };
  const paste = useEffectEvent(event => {
    if (isField(event.target) || asking()) return;
    const picture = [...event.clipboardData?.files ?? []].find(isPicture);
    if (picture) {
      event.preventDefault();
      readPicture(picture);
      return;
    }
    const text = event.clipboardData?.getData('text/plain').trim();
    if (!text) return;
    event.preventDefault();
    // Whatever is not a link is something to look for.
    askFor(text);
  });
  const arrow = useEffectEvent(event => {
    const delta = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || isField(event.target) || event.target.closest?.(ownArrows)) return;
    if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && turnMenu(event.key === 'ArrowRight')) event.preventDefault();
    if (!delta) return;
    if (stepMenu(delta)) { event.preventDefault(); return; }
    const step = asking() ? null : stepRow(delta);
    if (!step) return;
    event.preventDefault();
    const { from, to } = step;
    if (!to) return;
    if (event.shiftKey) {
      if (from && !picked?.size) does.choose(from.track, from.order);
      does.choose(to.track, to.order, { range: true });
    } else if (click === 'choose') does.choose(to.track, to.order);
  });
  const carry = useEffectEvent(entry => does.carry(entry));
  const wheel = useEffectEvent(entry => does.wheel(entry));
  const dropSongs = useEffectEvent((aim, songs) => does.dropSongs(aim, songs));
  const tell = useEffectEvent(aim => {
    if (!aim) return 'A una playlist, a favoritos o a la cola';
    if (aim.list) return 'Mover aquí';
    return aim.to === 'queue' ? 'Añadir a la cola' : aim.to === 'saved' ? 'Añadir a favoritos' : aim.to === 'new' ? 'Crear una playlist' : `Añadir a «${listCalled(listIn(aim.to)) ?? ''}»`;
  });
  useEffect(() => {
    const pasted = event => paste(event);
    const pressed = event => arrow(event);
    window.addEventListener('paste', pasted);
    window.addEventListener('keydown', pressed);
    const stop = watchSongs({ carry: entry => carry(entry), tell: aim => tell(aim), drop: (aim, songs) => dropSongs(aim, songs), wheel: entry => wheel(entry) });
    return () => {
      window.removeEventListener('paste', pasted);
      window.removeEventListener('keydown', pressed);
      stop();
    };
  }, []);

  const receive = async ({ files, text, to }) => {
    if (asking()) return;
    if (!files.length) { askFor(firstLink(text)); return; }
    const assets = (await Promise.all(files.map(file => windows.take(file).catch(() => [])))).flat();
    const { music, pictures, lists } = sortDropped(assets);
    const listId = listIn(to);
    if (!editable) does.tell('Tu biblioteca aún no está lista.');
    else if (music.length) does.addMusicFiles(music, listId);
    else if (pictures.length && listId) does.setCover(listId, pictures[0].uri, pictures[0].name.split('.').pop().toLowerCase());
    else if (lists.length) does.importList(await windows.files.read(lists[0].uri, 'utf8'), listName(lists[0].name));
    else if (files.some(isPicture)) readPicture(files.find(isPicture));
    else does.tell(files.length === 1 ? 'Ondarco no sabe abrir eso. Trae música, una carpeta con música o una lista de canciones.' : 'No hay música en lo que has soltado.');
  };
  const incoming = useDrops(what => { receive(what).catch(() => does.tell('No se pudo leer lo que has soltado.')); }, stage?.name !== 'scan');
  const addFolder = () => {
    windows.pickFolder().then(assets => {
      if (!assets) return;
      if (assets.length) does.addMusicFiles(assets);
      else does.tell('En esa carpeta no hay música que Ondarco sepa abrir.');
    }).catch(() => does.tell('No se pudo abrir esa carpeta.'));
  };

  const orders = {
    toggle: audio.togglePlayback, next: () => audio.skip(1), previous: () => audio.skip(-1),
    favorite: () => does.save(track), addCurrent: () => nav.showDialog('add', { track }), radio: () => nav.playRadio(track),
    artist: () => nav.openCreator({ id: track.creatorId, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId }),
    album: () => nav.openCollection(albumOf(track)), wave: () => nav.playWave(), player: nav.openPlayer, disc: does.disc, room: does.room,
    lyrics: () => does.turn('lyrics'), queue: () => does.turn('queue'), saveQueue: does.saveQueue, shuffle: audio.toggleShuffle, repeat: audio.cycleRepeat,
    mute: sound.mute, output: () => openStage('output'),
    sleep: option => {
      audio.setSleepTimer(option);
      does.tell(!option ? 'Temporizador quitado.' : option === 'track' ? 'La música parará al acabar esta canción.' : `La música parará en ${option} ${option === 1 ? 'minuto' : 'minutos'}.`);
    },
    create: () => nav.showDialog('create'), createCalled: does.createCalled, folder: () => nav.showDialog('folder-create'), import: () => nav.showDialog('import'), scan: nav.scanPlaylist, files: does.addFiles, musicFolder: addFolder,
    tab: does.goTo, section: section => { does.uncover(); nav.openLibrarySection(section); }, history: nav.openHistory, stations: () => { does.uncover(); nav.browseRadio(); },
    theme: nav.changeTheme, private: does.private, fold: () => deskStore.set({ folded: !folded }),
    fullScreen: () => windows?.fullScreen(), refresh: does.refresh, shortcuts: () => openStage('shortcuts'), settings: section => nav.openSettings(section || undefined),
    volume: sound.set, speed: rate => {
      audio.setRate(rate);
      does.tell(audio.canSetRate ? `Velocidad ${String(rate).replace('.', ',')}×.` : 'Esto no se puede oír a otra velocidad.');
    },
    fade: crossfade => nav.setPreference({ crossfade }), moment: seconds => audio.seekTo(seconds, session.revision),
    jump: seconds => audio.seekTo(Math.max(0, playbackSeconds(audio) + seconds), session.revision),
    link: does.offer, video: does.playVideo, searchFor: does.searchFor,
  };
  const { open } = does;
  /** What is open over the window, one thing at a time. */
  const drawStage = () => {
    if (incoming) return <DropSheet incoming={incoming} name={listCalled(listIn(incoming.to))} />;
    if (stage?.name === 'shortcuts') return <ShortcutSheet onClose={() => closeStage('shortcuts')} />;
    if (stage?.name === 'output') return <OutputSheet onClose={() => closeStage('output')} onFail={does.tell} />;
    if (stage?.name === 'scan') {
      const { onCode, onLeave } = stage.props;
      const leave = () => { closeStage('scan'); onLeave(); };
      return <ScanSheet onClose={leave} onCode={text => {
        // A song is not what the scanner of playlists was opened for, but it is what the code brings.
        if (musicLink(text)?.kind === 'song') { leave(); openCode(text); return; }
        closeStage('scan');
        onCode(text);
      }} />;
    }
    if (stage?.name !== 'commands') return null;
    const now = { track, saved, editable, folded, playing: Boolean(status.playing || status.isBuffering), shuffle: session.shuffle, repeat: session.repeat, sleeping: Boolean(sleep), waiting: session.upNext.length,
      privately: isPrivateSession(library), lyrics: mayHaveLyrics(track), muted: sound.level === 0, canNext: Boolean(audio.canNext) };
    return <CommandPalette now={now} library={library} tracksById={tracksById} duration={status.duration} first={stage.props?.text} onClose={() => closeStage('commands')}
      onOrder={(run, values) => orders[run]?.(...values)} onForget={does.forgetSearch}
      does={{ play: entry => nav.play(entry, [entry]), next: entry => does.queueSong(entry, true), queue: entry => does.queueSong(entry, false), playAll: entry => nav.playEntry(entry), queueAll: entry => nav.playEntry(entry, nav.enqueueAll), open }} />;
  };
  return (
    <>
      <DiscLink audio={audio} sound={sound} saved={saved} editable={editable} />
      {drawStage()}
    </>
  );
}
