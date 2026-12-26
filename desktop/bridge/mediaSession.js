/**
 * The card of what plays that Windows shows over its volume and on its lock screen, and the keys for music of a keyboard or of
 * some headphones: the place of the Lock Screen of a phone.
 */
const session = globalThis.navigator?.mediaSession;
const step = 10;

let owner = null;
let shown = { title: '', artist: '', artworkUrl: '' };
let covers = 0;
let coverAt = '';

/** Windows only takes a cover from the web or as data: those of the app are handed over as data. */
async function coverFor(url) {
  if (!url || /^(?:https|data):/.test(url)) return url;
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(/** @type {string} */ (reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function present(metadata = {}) {
  if (!session) return;
  const { title = '', artist = '', albumTitle = '', artworkUrl = '' } = metadata;
  shown = { title, artist, artworkUrl };
  const write = src => {
    session.metadata = new MediaMetadata({ title, artist: artist ?? '', album: albumTitle ?? '', artwork: src ? [{ src, sizes: '512x512' }] : [] });
  };
  const turn = ++covers;
  if (artworkUrl === coverAt || /^(?:https|data):/.test(artworkUrl) || !artworkUrl) write(artworkUrl);
  else {
    write('');
    coverFor(artworkUrl).then(src => { if (turn === covers) write(src); }).catch(() => {});
  }
  coverAt = artworkUrl;
}

function place(deck) {
  if (!session || deck !== owner) return;
  session.playbackState = deck.wanted ? 'playing' : 'paused';
  try {
    const { duration, currentTime, audio } = deck;
    if (duration > 0) session.setPositionState({ duration, position: Math.min(duration, currentTime), playbackRate: audio.playbackRate || 1 });
    else session.setPositionState();
  } catch { /* A moment past the end. */ }
}

const act = (action, run) => {
  try { session?.setActionHandler(action, run); } catch { /* This version does not know it. */ }
};

/** Puts `deck` on the card, with what can be done from there. */
export function putOn(deck, active, metadata, options = {}) {
  if (!active) { leave(deck); return; }
  owner = deck;
  present(metadata);
  const jump = by => () => { deck.seekTo(Math.max(0, Math.min(deck.duration || Infinity, deck.currentTime + by))); };
  act('play', () => deck.play());
  act('pause', () => deck.pause());
  act('stop', () => deck.pause());
  act('seekto', options.isLiveStream ? null : ({ seekTime }) => { if (Number.isFinite(seekTime)) deck.seekTo(seekTime); });
  act('seekbackward', options.showSeekBackward ? jump(-step) : null);
  act('seekforward', options.showSeekForward ? jump(step) : null);
  act('nexttrack', options.showNextTrack ? () => deck.emit('remoteCommand', { command: 'next' }) : null);
  act('previoustrack', options.showPreviousTrack ? () => deck.emit('remoteCommand', { command: 'previous' }) : null);
  place(deck);
}

/** Other words for the card: the song that is coming, which another player may bring. */
export function describe(metadata) {
  if (!owner && !shown.title) return;
  present(metadata);
}

export function follow(deck) { place(deck); }

export function leave() {
  if (!session) return;
  owner = null;
  shown = { title: '', artist: '', artworkUrl: '' };
  covers++;
  session.metadata = null;
  session.playbackState = 'none';
}
