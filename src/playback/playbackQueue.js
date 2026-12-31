import { sameRecording, uniqueRecordings } from './recordingIdentity.js';

/** @typedef {import('../library/listeningLibrary.js').FolioTrack} FolioTrack */
/** @typedef {'off' | 'all' | 'one'} RepeatMode */
/** @typedef {{current: FolioTrack | null, history: FolioTrack[], heard: FolioTrack[], upNext: FolioTrack[], order: FolioTrack[], shuffle: boolean, repeat: RepeatMode, revision: number}} PlaybackQueue */
/**
 * @typedef {{
 *   type: 'restore', session: Omit<PlaybackQueue, 'revision' | 'repeat'>
 * } | {
 *   type: 'play', track?: FolioTrack, tracks?: FolioTrack[], seed?: number, shuffle?: boolean
 * } | {
 *   type: 'play-pending' | 'remove', id: string
 * } | {
 *   type: 'move', id: string, delta: number
 * } | {
 *   type: 'move-to', id: string, index: number
 * } | {
 *   type: 'set-repeat', repeat: RepeatMode
 * } | {
 *   type: 'enqueue-many', tracks: FolioTrack[]
 * } | {
 *   type: 'describe', songs: FolioTrack[]
 * } | {
 *   type: 'put-back', upNext: FolioTrack[], order: FolioTrack[]
 * } | {
 *   type: 'next', automatic?: boolean, revision?: number
 * } | {
 *   type: 'continue', track: FolioTrack, revision: number
 * } | {
 *   type: 'toggle-shuffle', seed?: number
 * } | {
 *   type: 'play-next' | 'enqueue' | 'recommend', track: FolioTrack
 * } | {
 *   type: 'clear-session' | 'restart' | 'previous' | 'clear-up-next' | 'cycle-repeat'
 * }} PlaybackQueueAction
 */

/** @type {PlaybackQueue} */
export const initialPlaybackQueue = {
  current: null,
  history: [],
  heard: [],
  upNext: [],
  order: [],
  shuffle: false,
  repeat: 'off',
  revision: 0,
};

const repeatModes = /** @type {const} */ (['off', 'all', 'one']);

/** @param {FolioTrack[]} tracks @param {number} [seed] */
function shuffledTracks(tracks, seed) {
  const result = tracks.slice();
  // The caller supplies the seed so React can replay the reducer deterministically.
  let random = Math.floor((typeof seed === 'number' && Number.isFinite(seed) ? seed : 0.5) * 4294967296) >>> 0;
  for (let index = result.length - 1; index > 0; index--) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const target = Math.floor(random / 4294967296 * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

/** @param {PlaybackQueue} state @param {FolioTrack} current @param {FolioTrack[]} history @param {FolioTrack[]} upNext */
function startTrack(state, current, history, upNext) {
  const heard = state.heard.some(entry => sameRecording(entry, current)) ? state.heard : [...state.heard, current];
  return { ...state, current, history, heard, upNext: upNext.filter(track => !sameRecording(track, current)),
    revision: state.revision + 1 };
}

/** @param {PlaybackQueue} state @param {FolioTrack | undefined} track @param {FolioTrack[]} [tracks] @param {number} [seed] @param {boolean} [shuffle] */
function playSession(state, track, tracks, seed, shuffle) {
  if (shuffle) {
    // Shuffle play starts from a random recording rather than the first one listed.
    const pool = uniqueRecordings((tracks ?? (track ? [track] : [])).filter(entry => entry?.isPlayable !== false));
    if (!pool.length) return state;
    return playSession({ ...state, shuffle: true }, shuffledTracks(pool, seed)[0], pool, seed);
  }
  if (!track?.id) return state;

  const order = uniqueRecordings(tracks ?? [track]);
  let index = order.findIndex(entry => sameRecording(entry, track));
  if (index === -1) {
    order.unshift(track);
    index = 0;
  } else {
    order[index] = track;
  }

  const session = { ...state, order, heard: [] };
  if (state.shuffle) return startTrack(session, track, [], shuffledTracks(order.filter(entry => entry !== track), seed));
  return startTrack(session, track, order.slice(0, index), order.slice(index + 1));
}

/** @param {PlaybackQueue} state @param {number} index */
function playPending(state, index) {
  if (index < 0 || index >= state.upNext.length) return state;
  const history = state.current ? [...state.history, state.current] : state.history.slice();
  history.push(...state.upNext.slice(0, index));
  return startTrack(state, state.upNext[index], history, state.upNext.slice(index + 1));
}

/** @param {PlaybackQueue} state */
function restart(state) {
  return state.current ? { ...state, revision: state.revision + 1 } : state;
}

/** Whether the next button has somewhere to go. Repeat All wraps around to the start of the queue. */
/** @param {PlaybackQueue} state */
export function canAdvanceQueue(state) {
  return state.upNext.length > 0 || (state.repeat === 'all' && Boolean(state.current) && state.order.length > 0);
}

/** Whether playback continues by itself when the current recording ends. */
/** @param {PlaybackQueue} state */
export function canContinueQueue(state) {
  return canAdvanceQueue(state) || (state.repeat === 'one' && Boolean(state.current));
}

/** @param {PlaybackQueue} state @param {boolean} [automatic] @param {number} [revision] */
function advance(state, automatic, revision) {
  if (automatic && (!state.current || (revision !== undefined && revision !== state.revision))) return state;
  // Repeat One replays the recording when it ends; a manual skip still moves on.
  if (automatic && state.repeat === 'one' && state.current) return restart(state);
  if (state.upNext.length) return playPending(state, 0);
  if (state.repeat !== 'all' || !state.current || !state.order.length) return state;
  // Repeat All starts a new pass over the original selection, so recordings may be heard again.
  const order = state.order;
  const first = state.shuffle ? shuffledTracks(order, state.revision / 7919 % 1)[0] : order[0];
  return { ...playSession({ ...state, history: [] }, first, order, (state.revision + 1) / 7919 % 1), repeat: state.repeat };
}

/** Back to the song before. The one that is left waits first in the queue: "next" goes back to it, and not past it. */
/** @param {PlaybackQueue} state */
function previous(state) {
  if (!state.history.length) return restart(state);
  const current = state.history[state.history.length - 1];
  const back = startTrack(state, current, state.history.slice(0, -1), state.upNext);
  return state.current ? schedule(back, state.current, true, true) : back;
}

/** How many songs at the head of the queue the listener put there by hand. */
/** @param {FolioTrack[]} upNext */
function queuedCount(upNext) {
  const index = upNext.findIndex(entry => !entry.queued);
  return index === -1 ? upNext.length : index;
}

/**
 * The three parts of what comes next, in the order they play, as Spotify shows them: what the listener queued by hand,
 * then what follows of what they put on (an album, a playlist), then the recommendations added after it.
 * @param {FolioTrack[]} upNext
 */
export function queueSections(upNext) {
  const queued = queuedCount(upNext);
  let tail = upNext.length;
  while (tail > queued && upNext[tail - 1].recommended && !upNext[tail - 1].blended) tail--;
  return { queued: upNext.slice(0, queued), next: upNext.slice(queued, tail), recommended: upNext.slice(tail) };
}

/** @param {PlaybackQueue} state @param {FolioTrack} song */
const wasHeard = (state, song) => state.heard.some(entry => sameRecording(entry, song));

/** A song chosen by hand, whatever it was before: it is the listener's now, and no longer a recommendation. */
/** @param {FolioTrack} song @returns {FolioTrack} */
function chosenByHand(song) {
  if (song.queued && !song.recommended && !song.blended) return song;
  const { recommended: _recommended, blended: _blended, ...track } = song;
  return { ...track, queued: true };
}

/**
 * What waits, each recording once. A song that already played only waits again when it was queued by hand.
 * @param {FolioTrack[]} upNext @param {FolioTrack[]} heard
 */
function waiting(upNext, heard) {
  const fresh = new Set(uniqueRecordings(upNext, heard));
  return uniqueRecordings(upNext.filter(track => track.queued || fresh.has(track)));
}

/**
 * A song put in the queue. By hand (`manual`) it is marked as queued and goes after the other songs queued by hand,
 * before what follows of the album or playlist; `first` puts it before them all. A recommendation goes at the end.
 *
 * By hand a song can be heard again, also the one that plays. `order`, which Repeat All goes over, keeps it where it was:
 * it is one song of the selection that sounds twice, not two.
 * @param {PlaybackQueue} state @param {FolioTrack} song @param {boolean} first @param {boolean} [manual]
 */
function schedule(state, song, first, manual = false) {
  if (!song?.id) return state;
  const heard = wasHeard(state, song);
  if (heard && !manual) return state;
  const track = manual ? chosenByHand(song) : song;
  const remaining = state.upNext.filter(entry => !sameRecording(entry, track));
  const at = first ? 0 : manual ? queuedCount(remaining) : remaining.length;
  const upNext = [...remaining.slice(0, at), track, ...remaining.slice(at)];
  if (heard) return { ...state, upNext };

  const order = state.order.filter(entry => !sameRecording(entry, track));
  if (first) {
    const pending = new Set(remaining.filter(entry => !wasHeard(state, entry)).map(entry => entry.id));
    const index = order.findIndex(entry => pending.has(entry.id));
    order.splice(index === -1 ? order.length : index, 0, song);
  } else {
    order.push(song);
  }

  return { ...state, order, upNext };
}

/** @param {PlaybackQueue} state @param {string} id */
function removePending(state, id) {
  const gone = state.upNext.find(entry => entry.id === id);
  if (!gone) return state;
  const upNext = state.upNext.filter(entry => entry.id !== id);
  // One that already played stays in the selection: only its second time is taken out.
  return { ...state, upNext, order: wasHeard(state, gone) ? state.order : state.order.filter(entry => entry.id !== id) };
}

/** @param {PlaybackQueue} state @param {string} id @param {number} delta */
function movePending(state, id, delta) {
  if (delta !== -1 && delta !== 1) return state;
  const index = state.upNext.findIndex(entry => entry.id === id);
  const destination = index + delta;
  if (index < 0 || destination < 0 || destination >= state.upNext.length) return state;

  const upNext = state.upNext.slice();
  const entry = upNext[index];
  const neighbor = upNext[destination];
  [upNext[index], upNext[destination]] = [neighbor, entry];
  // A song waiting for its second time has its place in the selection already.
  if (wasHeard(state, entry) || wasHeard(state, neighbor)) return { ...state, upNext };

  const order = state.order.filter(track => track.id !== id);
  const anchor = order.findIndex(track => track.id === neighbor.id);
  order.splice(anchor === -1 ? order.length : anchor + (delta > 0 ? 1 : 0), 0, entry);
  return { ...state, order, upNext };
}

/** @param {PlaybackQueue} state @param {string} id @param {number} index */
function movePendingTo(state, id, index) {
  const from = state.upNext.findIndex(entry => entry.id === id);
  if (from < 0 || !Number.isInteger(index)) return state;
  const target = Math.max(0, Math.min(state.upNext.length - 1, index));
  let next = state;
  const step = target > from ? 1 : -1;
  for (let position = from; position !== target; position += step) next = movePending(next, id, step);
  return next;
}

/** @param {PlaybackQueue} state @param {FolioTrack[]} tracks */
function enqueueMany(state, tracks) {
  return (Array.isArray(tracks) ? tracks : []).reduce((next, track) => schedule(next, track, false, true), state);
}

/** @param {PlaybackQueue} state */
function clearUpNext(state) {
  if (!state.upNext.length) return state;
  const pending = new Set(state.upNext.filter(entry => !wasHeard(state, entry)).map(entry => entry.id));
  return { ...state, upNext: [], order: state.order.filter(entry => !pending.has(entry.id)) };
}

/**
 * "Deshacer" after emptying the queue: the songs that waited then (`upNext`, `order`) come back, around the ones that have
 * been added meanwhile, each part in its place.
 * @param {PlaybackQueue} state @param {FolioTrack[]} upNext @param {FolioTrack[]} order
 */
function putBack(state, upNext, order) {
  if (!Array.isArray(upNext) || !upNext.length) return state;
  const before = queueSections(upNext);
  const now = queueSections(state.upNext);
  const together = waiting([...before.queued, ...now.queued, ...now.next, ...before.next, ...before.recommended, ...now.recommended], state.heard);
  const old = Array.isArray(order) ? order : [];
  // Something else was put on meanwhile: its selection goes first.
  const same = Boolean(state.current) && old.some(entry => sameRecording(entry, /** @type {FolioTrack} */ (state.current)));
  return { ...state, upNext: together, order: uniqueRecordings(same ? [...old, ...state.order] : [...state.order, ...together]) };
}

/**
 * What is known now of some songs, wherever they are in the queue: what plays, the place of each one and who put it there stay as they are.
 * @param {PlaybackQueue} state @param {FolioTrack[]} songs
 */
function describe(state, songs) {
  const known = new Map((Array.isArray(songs) ? songs : []).map(song => [song.id, song]));
  /** @template {FolioTrack} T @param {T[]} list @returns {T[]} */
  const update = list => (list.some(track => known.has(track.id)) ? list.map(track => ({ ...track, ...known.get(track.id) })) : list);
  const [current = null] = state.current ? update([state.current]) : [];
  const next = { ...state, current, history: update(state.history), heard: update(state.heard), order: update(state.order), upNext: update(state.upNext) };
  return current === state.current && next.history === state.history && next.heard === state.heard && next.order === state.order && next.upNext === state.upNext ? state : next;
}

/** @param {PlaybackQueue} state @param {unknown} repeat */
function setRepeat(state, repeat) {
  const mode = repeatModes.find(value => value === repeat);
  return !mode || mode === state.repeat ? state : { ...state, repeat: mode };
}

/** Shuffle mixes what follows of the album or playlist: the songs queued by hand and the recommendations keep their place. */
/** @param {PlaybackQueue} state @param {number} [seed] */
function toggleShuffle(state, seed) {
  const { queued, next, recommended } = queueSections(state.upNext);
  if (!state.shuffle) return { ...state, shuffle: true, upNext: [...queued, ...shuffledTracks(next, seed), ...recommended] };

  const positions = new Map(state.order.map((track, index) => [track.id, index]));
  const ordered = next.slice().sort((left, right) =>
    (positions.get(left.id) ?? positions.size) - (positions.get(right.id) ?? positions.size));
  return { ...state, shuffle: false, upNext: [...queued, ...ordered, ...recommended] };
}

/** @param {Omit<PlaybackQueue, 'revision' | 'repeat'>} session */
export function normalizePlaybackQueue(session) {
  const { current, history, shuffle } = session;
  // Older sessions only kept navigation history. Include it when migrating a saved queue.
  const heard = uniqueRecordings([...(session.heard ?? history), ...(current ? [current] : [])]);
  return { current, history, shuffle, heard, order: uniqueRecordings(session.order),
    upNext: waiting(session.upNext.filter(track => track.isPlayable !== false), heard) };
}

/** @param {PlaybackQueue} state @param {PlaybackQueueAction} action @returns {PlaybackQueue} */
export function playbackQueueReducer(state, action) {
  switch (action.type) {
    case 'restore':
      // Repeat is a choice for the current listening session and never resumes after a relaunch.
      return state === initialPlaybackQueue
        ? { ...normalizePlaybackQueue(action.session), repeat: 'off', revision: action.session.current ? 1 : 0 }
        : state;
    case 'clear-session':
      return { ...initialPlaybackQueue, revision: state.revision + 1 };
    case 'play':
      return playSession(state, action.track, action.tracks, action.seed, action.shuffle === true);
    case 'play-pending':
      return playPending(state, state.upNext.findIndex(entry => entry.id === action.id));
    case 'restart':
      return restart(state);
    case 'next':
      return advance(state, action.automatic, action.revision);
    case 'continue':
      if (!state.current || state.revision !== action.revision || canAdvanceQueue(state)) return state;
      return advance(schedule(state, action.track, false), true, action.revision);
    case 'previous':
      return previous(state);
    case 'play-next':
      return schedule(state, action.track, true, true);
    case 'enqueue':
      return schedule(state, action.track, false, true);
    case 'recommend':
      return schedule(state, action.track, false);
    case 'remove':
      return removePending(state, action.id);
    case 'move':
      return movePending(state, action.id, action.delta);
    case 'move-to':
      return movePendingTo(state, action.id, action.index);
    case 'enqueue-many':
      return enqueueMany(state, action.tracks);
    case 'clear-up-next':
      return clearUpNext(state);
    case 'put-back':
      return putBack(state, action.upNext, action.order);
    case 'describe':
      return describe(state, action.songs);
    case 'set-repeat':
      return setRepeat(state, action.repeat);
    case 'cycle-repeat':
      return setRepeat(state, repeatModes[(repeatModes.indexOf(state.repeat) + 1) % repeatModes.length]);
    case 'toggle-shuffle':
      return toggleShuffle(state, action.seed);
    default:
      return state;
  }
}
