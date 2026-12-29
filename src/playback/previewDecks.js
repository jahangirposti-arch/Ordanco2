import { clipOf } from '../library/discoverFeed.js';

/**
 * What sounds in Descubrir: a piece of each song, on two players of its own that take turns, so that the next song is already
 * there when one gets to it. The player of the app has no part in it: what was playing waits as it was.
 *
 * @typedef {import('../library/listeningLibrary.js').FolioTrack} FolioTrack
 * @typedef {import('../library/discoverFeed.js').Clip} Clip
 * @typedef {'empty' | 'loading' | 'ready' | 'over' | 'failed'} Stage
 * @typedef {{ id: string | null, stage: Stage, paused: boolean, waiting: boolean, whole: boolean, clip: Clip | null, duration: number }} Heard
 *   what the page shows of the song it is on; `waiting` is whether it is short of data, and `whole` whether it goes on past its piece
 * @typedef {{ nativeSource: any, fallbackUri?: string, loudnessDb?: number, loudness?: Promise<number | undefined>, untried?: boolean,
 *   reserve?: { name: string, excerpt?: boolean } }} Source
 */

const rampStep = 40;
const rises = 340;
const falls = 170;
// A song that ends its piece goes away in this long.
const farewell = 900;
// What a player says right after it is given another song may still be about the one before.
const settling = 140;
const askEvery = 200;
// The song does not wait longer than this to know where its chorus is, once it could already sound.
const patience = 2600;
const deadline = 16_000;

const nothing = () => {};
/** @param {number} ms */
const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });
/** What `promise` gives, or null when it fails or takes longer than `ms`. @template T @param {Promise<T>} promise @param {number} ms @returns {Promise<T | null>} */
const within = (promise, ms) => Promise.race([promise.catch(() => null), wait(ms).then(() => null)]);

/** One of the players, and the song that is on it. @param {any} player */
const slotOf = player => ({
  player, track: /** @type {FolioTrack | null} */ (null), stage: /** @type {Stage} */ ('empty'), clip: /** @type {Clip | null} */ (null), duration: 0,
  gain: 1, level: 0, waiting: false, leaving: false, excerpt: false, controller: /** @type {AbortController | null} */ (null), ramp: /** @type {any} */ (null),
});
/** @typedef {ReturnType<typeof slotOf>} Slot */

/**
 * @param {{ players: any[], resolve: (track: FolioTrack, signal: AbortSignal) => Promise<Source>,
 *   findClip: (track: FolioTrack, duration: number, signal: AbortSignal) => Promise<Clip>, gainOf?: (loudnessDb?: number) => number, forget?: (uri: string) => void }} from
 *   `resolve` finds the audio of a song, `findClip` what is to be heard of it, `gainOf` how loud, and `forget` lets go of a kept address that no longer opens
 */
export function createPreviews({ players, resolve, findClip, gainOf = () => 1, forget = nothing }) {
  const slots = players.map(slotOf);
  let active = slots[0];
  /** @type {FolioTrack | null} */
  let upcoming = null;
  let paused = false;
  let held = false;
  let ahead = true;
  let volume = 1;
  /** The songs that go on past their piece. @type {Set<string>} */
  const kept = new Set();
  const listeners = new Set();
  const watchers = new Set();
  let onOver = nothing;

  /** @type {Heard} */
  let shown = { id: null, stage: 'empty', paused: false, waiting: false, whole: false, clip: null, duration: 0 };
  function tell() {
    const { track, stage, waiting, clip, duration } = active;
    const next = { id: track?.id ?? null, stage, paused, waiting, whole: Boolean(track && kept.has(track.id)), clip, duration };
    if (Object.keys(next).every(key => Object.is(next[key], shown[key]))) return;
    shown = next;
    listeners.forEach(listener => listener());
  }

  /** @param {Slot} slot @param {(player: any) => any} what */
  const ask = (slot, what) => { try { return what(slot.player); } catch { return undefined; } };
  /** @param {Slot} slot @param {number} level */
  function setLevel(slot, level) {
    slot.level = level;
    ask(slot, player => { player.volume = Math.max(0, Math.min(1, level * slot.gain * volume)); });
  }
  /** @param {Slot} slot @param {number} to @param {number} ms @param {() => void} [then] */
  function ramp(slot, to, ms, then = nothing) {
    clearInterval(slot.ramp);
    const from = slot.level;
    const start = Date.now();
    slot.ramp = setInterval(() => {
      const done = Math.min(1, (Date.now() - start) / ms);
      setLevel(slot, from + (to - from) * done);
      if (done < 1) return;
      clearInterval(slot.ramp);
      slot.ramp = null;
      then();
    }, rampStep);
  }

  /** Takes the song off a player. @param {Slot} slot */
  function clear(slot) {
    slot.controller?.abort();
    clearInterval(slot.ramp);
    Object.assign(slot, { track: null, stage: 'empty', clip: null, duration: 0, waiting: false, leaving: false, controller: null, ramp: null });
    ask(slot, player => player.pause());
    ask(slot, player => player.replace(null));
    setLevel(slot, 0);
  }

  /** Gives a player its audio, and waits until it can sound. @param {Slot} slot @param {any} source @param {AbortSignal} signal */
  async function load(slot, source, signal) {
    slot.player.replace(source);
    await wait(settling);
    for (;;) {
      if (signal.aborted) return;
      const status = slot.player.currentStatus;
      if (status?.error) throw new Error(String(status.error));
      if (status?.isLoaded && slot.player.isLoaded) return;
      await wait(askEvery);
    }
  }

  /** @param {Slot} slot @param {FolioTrack} track @param {AbortSignal} signal */
  async function loadSong(slot, track, signal) {
    for (let attempt = 0; ; attempt++) {
      const source = await resolve(track, signal);
      if (signal.aborted) return;
      slot.gain = gainOf(source.loudnessDb);
      slot.excerpt = source.reserve?.excerpt === true;
      // A slower client of YouTube says how loud it is later.
      source.loudness?.then(value => {
        if (signal.aborted || !Number.isFinite(value)) return;
        slot.gain = gainOf(value);
        if (!slot.ramp) setLevel(slot, slot.level);
      }).catch(nothing);
      try {
        await load(slot, source.nativeSource, signal);
        return;
      } catch (error) {
        if (signal.aborted) return;
        if (source.fallbackUri) {
          await load(slot, { ...source.nativeSource, uri: source.fallbackUri }, signal);
          return;
        }
        if (attempt || !source.untried || !source.nativeSource?.uri) throw error;
        forget(source.nativeSource.uri);
      }
    }
  }

  /** @param {Slot} slot @param {FolioTrack} track */
  async function open(slot, track) {
    clear(slot);
    const controller = new AbortController();
    const { signal } = controller;
    Object.assign(slot, { track, stage: 'loading', controller });
    const late = setTimeout(() => {
      if (signal.aborted) return;
      controller.abort();
      fail(slot);
    }, deadline);
    try {
      // The lyrics of a song are told apart by how long it is: when that is known they are looked for meanwhile.
      const early = Number(track.duration) > 0 ? findClip(track, Number(track.duration), signal) : null;
      early?.catch(nothing);
      await loadSong(slot, track, signal);
      if (signal.aborted) return;
      slot.duration = ask(slot, player => player.duration) || Number(track.duration) || 0;
      // Half a minute of the song is already a piece of it: it is heard as it comes.
      const clip = slot.excerpt ? { ...clipOf([], slot.duration), start: 0, end: slot.duration || 30 }
        : await within(early ?? findClip(track, slot.duration, signal), patience) ?? clipOf([], slot.duration);
      if (signal.aborted) return;
      slot.clip = clip;
      if (clip.start > 0) await slot.player.seekTo(clip.start);
      if (signal.aborted) return;
      slot.stage = 'ready';
      if (slot === active) begin(slot);
      tell();
      loadNext();
    } catch {
      if (!signal.aborted) fail(slot);
    } finally {
      clearTimeout(late);
    }
  }

  /** @param {Slot} slot */
  function fail(slot) {
    const { track } = slot;
    clear(slot);
    Object.assign(slot, { track, stage: 'failed' });
    tell();
    // The next one may be heard.
    if (slot === active) loadNext();
  }

  /** @param {Slot} slot */
  function begin(slot) {
    if (paused || held) return;
    slot.leaving = false;
    ask(slot, player => player.play());
    ramp(slot, 1, rises);
  }
  /** @param {Slot} slot @param {number} [ms] @param {() => void} [then] */
  function quiet(slot, ms = falls, then = nothing) {
    slot.waiting = false;
    ramp(slot, 0, ms, () => {
      ask(slot, player => player.pause());
      then();
    });
  }

  /** The next song on the other player, once the one that is on the page sounds and the one before has gone. */
  function loadNext() {
    const other = slots.find(slot => slot !== active);
    if (!ahead || !other || !upcoming || active.stage === 'loading' || other.track?.id === upcoming.id || other.ramp) return;
    open(other, upcoming);
  }

  /** @param {Slot} slot @param {any} status */
  function hear(slot, status) {
    if (slot !== active || slot.stage !== 'ready' || !slot.clip || !slot.track) return;
    if (status.error) { fail(slot); return; }
    const whole = kept.has(slot.track.id);
    const { start, end } = slot.clip;
    const time = Number(status.currentTime) || 0;
    const length = slot.duration || end;
    slot.waiting = !paused && !held && Boolean(status.isBuffering) && !status.playing;
    if (status.didJustFinish || (!whole && status.playing && time >= end)) {
      slot.stage = 'over';
      slot.waiting = false;
      quiet(slot, 60);
      tell();
      onOver();
      return;
    }
    if (!whole && status.playing && !slot.leaving && time >= end - farewell / 1000 && end < length - 1) {
      slot.leaving = true;
      ramp(slot, 0, Math.max(120, (end - time) * 1000));
    }
    const span = whole ? length : end - start;
    const share = span > 0 ? Math.max(0, Math.min(1, (whole ? time : time - start) / span)) : 0;
    watchers.forEach(watcher => watcher(share));
    tell();
  }
  const subscriptions = slots.map(slot => slot.player.addListener?.('playbackStatusUpdate', status => hear(slot, status)));

  /** Hears the song of the page again from the start of its piece. */
  function replay() {
    const { clip, stage, track } = active;
    if (!clip || !track || (stage !== 'over' && stage !== 'ready')) return;
    const { signal } = active.controller ?? new AbortController();
    const slot = active;
    slot.stage = 'loading';
    slot.leaving = false;
    clearInterval(slot.ramp);
    slot.ramp = null;
    ask(slot, player => player.pause());
    setLevel(slot, 0);
    Promise.resolve(ask(slot, player => player.seekTo(clip.start))).catch(nothing).then(() => {
      if (signal.aborted || slot.track !== track) return;
      slot.stage = 'ready';
      if (slot === active) begin(slot);
      tell();
    });
    tell();
  }

  return {
    get: () => shown,
    /** @param {() => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** How far into what is heard of it the song is, from 0 to 1, each time its player says it. @param {(share: number) => void} watcher */
    watch(watcher) {
      watchers.add(watcher);
      return () => { watchers.delete(watcher); };
    },
    /** What to do when a song, or its piece, is over. @param {() => void} what */
    whenOver(what) { onOver = what; },

    /** The song of the page, and the one that comes after it. @param {FolioTrack} track @param {FolioTrack | null} [next] */
    show(track, next = null) {
      upcoming = next;
      if (active.track?.id === track.id) {
        if (active.stage === 'failed') open(active, track);
        else loadNext();
        tell();
        return;
      }
      const before = active;
      paused = false;
      const there = slots.find(slot => slot.track?.id === track.id && slot.stage !== 'failed');
      active = there ?? (before.track ? slots.find(slot => slot !== before) : undefined) ?? before;
      if (before !== active && before.track) {
        if (before.stage === 'ready' || before.stage === 'over') quiet(before, falls, () => { before.stage = 'over'; loadNext(); });
        else clear(before);
      }
      if (there && active.stage === 'over') replay();
      else if (!there) open(active, track);
      else if (active.stage === 'ready') begin(active);
      tell();
      loadNext();
    },
    /** Goes on past its piece, or not. @param {string} id @param {boolean} on */
    keep(id, on) {
      if (on) kept.add(id);
      else kept.delete(id);
      if (on && active.track?.id === id) {
        // It was saying goodbye, or had just left.
        if (active.stage === 'over') {
          active.stage = 'ready';
          begin(active);
        } else if (active.leaving) {
          active.leaving = false;
          ramp(active, 1, 200);
        }
      }
      tell();
    },
    toggle() {
      if (active.stage === 'over') { paused = false; replay(); return; }
      paused = !paused;
      if (active.stage === 'ready') {
        if (paused) quiet(active);
        else begin(active);
      }
      tell();
    },
    replay,
    /** Silent while the app is not in front, or something else sounds. @param {boolean} on */
    hold(on) {
      if (on === held) return;
      held = on;
      if (active.stage !== 'ready' || paused) return;
      if (held) quiet(active);
      else begin(active);
    },
    /** @param {{ volume: number, ahead: boolean }} how `ahead` is whether the next song is loaded before one gets to it */
    adjust(how) {
      ahead = how.ahead;
      if (how.volume === volume) return;
      volume = how.volume;
      for (const slot of slots) if (!slot.ramp) setLevel(slot, slot.level);
    },
    /** The song of the page and where it is, for it to go on in the player of the app. */
    current: () => ({ track: active.track, sounding: active.stage === 'ready' && !paused && !held,
      seconds: active.stage === 'ready' ? ask(active, player => player.currentTime) || 0 : active.clip?.start ?? 0 }),
    /** Goes away softly, and lets go of everything. @param {number} [ms] */
    stop(ms = falls) {
      upcoming = null;
      for (const slot of slots) {
        if (slot === active && slot.stage === 'ready') {
          slot.stage = 'over';
          quiet(slot, ms, () => clear(slot));
        } else clear(slot);
      }
    },
    /** Without a sound left, for when the page is gone. */
    release() {
      upcoming = null;
      onOver = nothing;
      slots.forEach(clear);
      subscriptions.forEach(subscription => subscription?.remove());
      listeners.clear();
      watchers.clear();
    },
  };
}
