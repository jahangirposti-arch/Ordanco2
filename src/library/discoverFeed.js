import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { songKey } from './songKey.js';
import { suits, take } from './wave.js';

/** @typedef {import('./listeningLibrary.js').FolioTrack} FolioTrack */
/** @typedef {import('../playback/chorusParts.js').Part} Part */
/** @typedef {{ track: FolioTrack, because?: string }} Card a song of the feed; `because` is the title of the liked one that brought it */
/** @typedef {{ start: number, end: number, from: 'chorus' | 'replayed' | 'middle' }} Clip what is heard of a song, in seconds, and why that */

/**
 * Descubrir: songs the listener does not know, one on each screen, that start where they are best known by. Here is which ones
 * they are, how one that is liked brings others like it, and from where to where each is heard.
 */

// The first ones Home found are the likeliest to be liked: each may only come out some places away from its own.
const shuffle = 9;
// With fewer than this left, the ones already seen come back, the oldest first.
const enough = 4;
// A line before the chorus, so that one hears it come.
const leadIn = 1.4;
const shortest = 28;
const longest = 48;
// Where a song is well under way, when nothing tells its chorus.
const wayIn = .27;
const farthest = 70;

/**
 * The songs that are new: not among the `known` ones, whichever recording it is, nor hidden, and each only once.
 * @param {FolioTrack[]} tracks @param {FolioTrack[]} known @param {Iterable<string>} hidden
 */
function newOnes(tracks, known, hidden) {
  const unwanted = new Set(hidden);
  const keys = new Set(known.map(songKey).filter(Boolean));
  return uniqueRecordings(tracks.filter(track => suits(track) && !unwanted.has(track.id)), known).filter(track => {
    const key = songKey(track);
    if (key && keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

/** One after the other, with its singer resting between two of theirs while there are others. @param {FolioTrack[]} pool @param {FolioTrack[]} before @param {number} count */
function spaced(pool, before, count) {
  const left = [...pool];
  const order = [...before];
  while (left.length && order.length < before.length + count) order.push(take(left, order));
  return order.slice(before.length);
}

/**
 * The songs of the feed: `fresh` is what Home has found, the best first, `known` what the listener saves and plays, and `seen` the
 * ids of those that already came out, the oldest first.
 * @param {{ fresh: FolioTrack[], known?: FolioTrack[], hidden?: Iterable<string>, seen?: string[], random?: () => number, limit?: number }} from
 * @returns {Card[]}
 */
export function buildFeed({ fresh, known = [], hidden = [], seen = [], random = Math.random, limit = 60 }) {
  const all = newOnes(fresh, known, hidden);
  const when = new Map(seen.map((id, at) => [id, at]));
  const unseen = all.filter(track => !when.has(track.id)).map((track, at) => ({ track, at: at + random() * shuffle })).sort((a, b) => a.at - b.at).map(({ track }) => track);
  const again = unseen.length < enough ? all.filter(track => when.has(track.id)).sort((a, b) => (when.get(a.id) ?? 0) - (when.get(b.id) ?? 0)) : [];
  const first = spaced(unseen, [], limit);
  return [...first, ...spaced(again, first, limit - first.length)].map(track => ({ track }));
}

/**
 * The feed with some songs `like` the one called `liked`: one every other card, after the one that follows the card `at` that is seen,
 * which is already loaded. The same feed when none of them is new.
 * @param {Card[]} feed @param {number} at @param {string} liked @param {FolioTrack[]} like
 * @param {{ known?: FolioTrack[], hidden?: Iterable<string>, seen?: string[], count?: number }} [with_]
 */
export function withSimilar(feed, at, liked, like, { known = [], hidden = [], seen = [], count = 3 } = {}) {
  const here = feed[at]?.track;
  if (!here) return feed;
  const passed = new Set(seen);
  const pool = newOnes(like, [...known, ...feed.map(card => card.track)], hidden).filter(track => !passed.has(track.id));
  const songs = spaced(pool, [here], count);
  if (!songs.length) return feed;
  const next = feed.slice(0, at + 2);
  const rest = feed.slice(at + 2);
  for (const track of songs) next.push({ track, because: liked }, ...rest.splice(0, 1));
  return [...next, ...rest];
}

/** The feed with more songs at its end, for when it is running out. The same feed when none of them is new. @param {Card[]} feed @param {FolioTrack[]} more @param {{ known?: FolioTrack[], hidden?: Iterable<string>, seen?: string[] }} [with_] */
export function withMore(feed, more, { known = [], hidden = [], seen = [] } = {}) {
  const passed = new Set(seen);
  const pool = newOnes(more, [...known, ...feed.map(card => card.track)], hidden).filter(track => !passed.has(track.id));
  const songs = spaced(pool, feed.slice(-2).map(card => card.track), pool.length);
  return songs.length ? [...feed, ...songs.map(track => ({ track }))] : feed;
}

/**
 * What is heard of a song: from just before its first chorus, or before the part people play again most (`parts`, of chorusParts.js),
 * until it is over; and from where the song is well under way when neither is known.
 * @param {Part[]} parts @param {number} duration of the song, or 0 when it is not known @returns {Clip}
 */
export function clipOf(parts, duration) {
  const whole = duration > 0 ? duration : Infinity;
  // One so near the end that there is nothing to hear after it is of no use.
  const part = parts.find(({ start }) => start + 8 < whole);
  if (part) {
    const start = Math.max(0, part.start - leadIn);
    return { start, end: Math.min(whole, start + Math.min(longest, Math.max(shortest, part.end - start + .4))), from: part.name ? 'replayed' : 'chorus' };
  }
  const start = duration > shortest * 2 ? Math.min(farthest, duration * wayIn) : 0;
  return { start, end: Math.min(whole, start + shortest), from: 'middle' };
}
