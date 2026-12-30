import { useEffect, useEffectEvent, useRef } from 'react';
import { searchFieldId } from '../components/SearchField.js';
import { takenKey } from '../playback/discoverKeys.js';
import { playbackSeconds } from '../playback/usePlaybackTime.js';
import { shortcutOf } from './shortcuts.js';
import { useCoverInk } from './windowInk.js';
import { windows } from './windows.js';

const volumeStep = .05;
const jump = 10;
// How long the field of Buscar may take to be on the page.
const fieldTries = 12;

/** What has the keyboard: something that is written in, or a button. */
function keyboardIn() {
  const at = /** @type {any} */ (document.activeElement);
  if (!at || at === document.body) return {};
  if (/^(?:INPUT|TEXTAREA)$/.test(at.tagName) || at.isContentEditable) return { writing: true };
  // One that was clicked keeps the keyboard, but nobody is going by it: a key only presses the one that was reached with Tab,
  // which shows its ring (desktop/bridge/surface.js).
  // With the keys on a song, the space bar is still that of the music: Intro plays it. A slider has no use for it either.
  return { pressing: document.documentElement.dataset.tabbing !== undefined && at.closest('[role]') !== null && !at.matches('[data-songtap], [role="slider"]') };
}

/** Leaves the field of Buscar ready to be written in, as soon as it is there. */
export function focusSearch(tries = fieldTries) {
  if (!windows) return;
  const field = /** @type {HTMLInputElement | null} */ (document.getElementById(searchFieldId));
  if (field) {
    // In the dock it is still opening, and the window would push it aside to bring all of it into sight.
    field.focus({ preventScroll: field.closest('[data-testid="bottom-dock"]') !== null });
    field.select();
  } else if (tries > 0) setTimeout(focusSearch, 50, tries - 1);
}

// What a key can still ask for while a sheet waits for an answer.
const always = new Set(['toggle', 'next', 'previous', 'forward', 'back', 'louder', 'quieter', 'mute']);

/**
 * The volume, for the keys, the orders and whatever else moves it: `mute` silences the music and brings it back as it was.
 * @param {{ previewVolume: (level: number) => void }} audio @param {{ value: number, onChange: (level: number) => void }} volume
 */
export function useLevel({ previewVolume }, { value: level, onChange }) {
  const loud = useRef(level || 1);
  useEffect(() => { if (level > 0) loud.current = level; }, [level]);
  const set = next => {
    const kept = Math.min(1, Math.max(0, Math.round(next * 100) / 100));
    previewVolume(kept);
    onChange(kept);
  };
  return { level, set, mute: () => set(level > 0 ? 0 : loud.current) };
}

/**
 * The app as a program of a computer: its keys, the buttons it has in the taskbar and by the clock, and its colours in the
 * frame of the window and in its icon. `sound` is its volume (useLevel), `does` what a key can ask for besides the music, by the names of
 * shortcuts.js, and `covered` whether the player, or Descubrir, is over the app. On a phone it does nothing.
 */
export function useDesktop({ audio, sound, colours, covered, does }) {
  const { track, session, status, canNext, canSeek, seekTo, togglePlayback, skip } = audio;
  const playing = Boolean(status.playing || status.isBuffering);
  const title = track?.title ?? '';
  const artist = track?.artist ?? '';
  const canSkip = Boolean(canNext);
  useEffect(() => { windows?.nowPlaying({ title, artist, playing, canSkip }).catch(() => {}); }, [artist, canSkip, playing, title]);

  const { paper, day } = colours;
  const ink = useCoverInk() ?? colours.ink;
  useEffect(() => { windows?.appearance({ ink, paper, day }).catch(() => {}); }, [day, ink, paper]);

  const run = useEffectEvent(({ type, tab }) => {
    const asking = document.querySelectorAll('[aria-modal="true"]').length > (covered ? 1 : 0);
    if (asking && !always.has(type)) {
      // The key that opens the orders, or the sheet of the keys, also closes them.
      does.within(type);
      return;
    }
    if (takenKey(type)) return;
    if (type === 'toggle') { if (track) togglePlayback(); return; }
    if (type === 'next') { if (canNext) skip(1); return; }
    if (type === 'previous') { if (track) skip(-1); return; }
    if (type === 'forward' || type === 'back') {
      if (canSeek) seekTo(Math.max(0, playbackSeconds(audio) + (type === 'forward' ? jump : -jump)), session.revision);
    } else if (type === 'louder' || type === 'quieter') sound.set(sound.level + (type === 'louder' ? volumeStep : -volumeStep));
    else if (type === 'mute') sound.mute();
    else does[type]?.(tab);
  });
  useEffect(() => {
    if (!windows) return undefined;
    const press = event => {
      const asked = event.defaultPrevented ? null : shortcutOf(event, keyboardIn());
      if (!asked) return;
      event.preventDefault();
      event.stopPropagation();
      run(asked);
    };
    // Before the page: a button that was clicked would take the space bar for itself.
    window.addEventListener('keydown', press, true);
    // The steps of the mouse among the pages are a matter of the window itself (desktop/bridge/device.js).
    const stop = windows.onCommand(command => { if (command !== 'back' && command !== 'onward') run({ type: command }); });
    return () => {
      window.removeEventListener('keydown', press, true);
      stop();
    };
  }, []);
}
