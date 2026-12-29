import { recordingIndex, uniqueRecordings } from '../playback/recordingIdentity.js';
import { listeningWeight } from './recommendations.js';

/** @typedef {import('./listeningLibrary.js').FolioTrack} FolioTrack */
/** @typedef {import('./listeningLibrary.js').HistoryEntry} HistoryEntry */

/**
 * "Tu onda": the music for when one does not want to choose. It is made of what the listener saves and plays, with new
 * songs in between, and each time it comes out different. Without a connection it is made of what the device has.
 */

/** How much of it is new, as the listener wants it: the values of `preferences.wave`. */
export const waveKinds = /** @type {const} */ (['mixed', 'known', 'new']);
/** @typedef {typeof waveKinds[number]} WaveKind */

const hour = 3600_000;
const day = 24 * hour;
// Whose turn it is, over and over: one of the listener's songs (true) or a new one.
const turns = { mixed: [true, true, false], known: [true], new: [false, false, false, true] };
// A singer does not come back until this many songs later, while there is someone else.
const rest = 2;

/** Whether a song is one that can be put on by itself. @param {FolioTrack} track */
export const suits = track => Boolean(track?.id && track.title) && track.kind !== 'station' && !track.live && track.isPlayable !== false;
/** @param {FolioTrack} track */
const singer = track => track.creatorId || String(track.artist ?? '').toLocaleLowerCase('es').trim();

/**
 * How likely one of the listener's songs is to come out. What was just heard steps aside, what was skipped does not
 * come back for a week, and a saved song that has not been heard for a month has a better chance.
 * @param {HistoryEntry | undefined} entry @param {boolean} saved @param {number} now
 */
function chance(entry, saved, now) {
  if (!entry) return saved ? 2.4 : 0;
  const since = now - (entry.lastPlayedAt || entry.lastActivityAt || 0);
  if (entry.lastEventType === 'skip' && since < 7 * day) return 0;
  const liking = (saved ? 2 : .4) + Math.max(0, listeningWeight(entry, now));
  return liking * (since < 2 * hour ? .04 : since < day ? .35 : saved && since > 30 * day ? 1.4 : 1);
}

/**
 * All of them in a random order in which the likelier ones tend to go first.
 * @param {FolioTrack[]} tracks @param {(track: FolioTrack) => number} weight @param {() => number} random
 */
function drawn(tracks, weight, random) {
  return tracks.map(track => ({ track, at: -Math.log(random()) / weight(track) })).sort((a, b) => a.at - b.at).map(({ track }) => track);
}

/**
 * Takes the next song of a pool out of it: the first one whose singer has not just sounded.
 * @param {FolioTrack[]} pool @param {FolioTrack[]} before
 */
export function take(pool, before) {
  const just = new Set(before.slice(-rest).map(singer));
  const index = pool.findIndex(track => !just.has(singer(track)));
  return pool.splice(Math.max(0, index), 1)[0];
}

/**
 * The songs of the wave, in order. Each carries `wave`, by which the app knows that this is what plays; the new ones are
 * marked as recommendations too, and the queue says so.
 * @param {{ saved: FolioTrack[], history: HistoryEntry[], fresh?: FolioTrack[], hidden?: Iterable<string>, kind?: WaveKind,
 *   now?: number, random?: () => number, limit?: number }} from
 * @returns {(FolioTrack & { wave: true })[]}
 */
export function buildWave({ saved, history, fresh = [], hidden = [], kind = 'mixed', now = Date.now(), random = Math.random, limit = 40 }) {
  const unwanted = new Set(hidden);
  const heard = new Map(history.map(entry => [entry.track.id, entry]));
  const heardIndex = recordingIndex(history.map(entry => entry.track));
  const savedIndex = recordingIndex(saved);
  /** @param {FolioTrack} track */
  const weight = track => chance(heard.get(track.id) ?? heard.get(heardIndex.find(track)?.id ?? ''), Boolean(savedIndex.find(track)), now);
  const wanted = /** @param {FolioTrack} track */ track => suits(track) && !unwanted.has(track.id);

  const own = uniqueRecordings([...saved, ...history.map(entry => entry.track)].filter(wanted));
  const known = drawn(own.filter(track => weight(track) > 0), weight, random);
  const unheard = uniqueRecordings(fresh.filter(wanted), own).map(track => ({ ...track, recommended: true, blended: true }));
  // Someone who has nothing yet starts with the new ones, whatever they asked for; and "known" is only that.
  const order = kind === 'known' && known.length ? turns.known : known.length ? turns[kind] : turns.new;
  const alone = order === turns.known;

  /** @type {FolioTrack[]} */
  const songs = [];
  while (songs.length < limit && (known.length || (!alone && unheard.length))) {
    const mine = order[songs.length % order.length];
    const pool = mine ? (known.length ? known : unheard) : unheard.length ? unheard : known;
    songs.push(take(pool, songs));
  }
  return songs.map(track => ({ ...track, wave: /** @type {const} */ (true) }));
}
