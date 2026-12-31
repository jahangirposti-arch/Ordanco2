import { keepCover } from '../library/videoThumbnails.js';
import { after } from './steadyTimer.js';
import { isOfRecord, songOfVideo, videoQuery, youtubeVideoId } from './youtubeData.js';
import { artworkFrom, getCollectionPage, getSongs, matchWords, searchMusic } from './youtubeMusic.js';

/**
 * Which recording is heard of a song that the catalogue gives by its video. Most of its albums and playlists come that way, and a music
 * video may begin with people talking, stop in the middle of the song or go on after it. So the song of the record is looked for, and
 * that is what sounds: with its length (the lyrics go with it), its cover and its credits. The song keeps its own id, so nothing the
 * listener has saved changes. A video without a song (a live take, a karaoke, something somebody uploaded) sounds as it is.
 *
 * What is found is kept on the device, so each video is looked for once.
 *
 * @typedef {{ id: string, title: string, artist: string, primaryArtist?: string, creatorId?: string, duration?: number, album?: string, albumId?: string, cover?: string }} RecordSong
 *   `id` is the video of YouTube Music that has only the song, and `cover` the address of its picture without a size
 * @typedef {{ at: number, song: RecordSong | null, own?: boolean }} Found
 *   without a `song` the video keeps its sound, and with `own` too: the listener wants it so, and may go back
 * @typedef {{ getItem: (key: string) => Promise<string | null>, setItem: (key: string, value: string) => Promise<unknown> }} Storage
 * @typedef {{ signal?: AbortSignal | null, wait?: number, fetchImpl?: typeof fetch }} Options
 */

const storageKey = 'folio.youtube.versions.v1';
const limit = 1200;
const saveDelay = 2000;
// A song may come out after its video: one that had none is looked for again after this long.
const againAfter = 14 * 24 * 3600_000;
// How long a song that is about to sound waits for this. After it, the video is heard, as it is without a connection; and with a
// catalogue that made one song wait for nothing, the next ones do not wait: until it answers, or for this long.
const patience = 2500;
const impatience = 90_000;

/** By video, the one that was found first goes first. @type {Map<string, Found>} */
const found = new Map();
/** The searches under way, by video. @type {Map<string, Promise<void>>} */
const asking = new Map();
/** The albums whose songs are on their way, by video. @type {Map<string, Promise<void>>} */
const albums = new Map();
/** @type {Set<() => void>} */
const listeners = new Set();
/** @type {Storage | null} */
let store = null;
let loading = Promise.resolve();
let saveTimer = /** @type {any} */ (null);
/** Until when nothing waits for the catalogue. */
let hurried = 0;

/** Told when the songs of one or more videos have been found. @param {() => void} listener */
export function onSongsFound(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function save() {
  const kept = store;
  if (!kept) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (store === kept) kept.setItem(storageKey, JSON.stringify([...found])).catch(() => {});
  }, saveDelay);
}

/** @param {string} videoId @param {Found} entry */
function put(videoId, entry) {
  found.delete(videoId);
  found.set(videoId, entry);
  // The oldest one goes, but what the listener chose stays.
  for (const [oldest, { own }] of found) {
    if (found.size <= limit) break;
    if (!own) found.delete(oldest);
  }
}

/** @param {string} videoId @param {any} song a song of YouTube Music, or null when the video has none */
function learn(videoId, song) {
  put(videoId, { at: Date.now(), song: song ? {
    id: song.externalId, title: song.title, artist: song.artist, primaryArtist: song.primaryArtist, creatorId: song.creatorId, duration: song.duration,
    album: song.album, albumId: song.albumId, cover: song.artworkUrl?.replace(/=[ws]\d+[^/]*$/, ''),
  } : null });
}

function tell() {
  save();
  listeners.forEach(listener => listener());
}

/** Plugs in the storage of the device, with what was found in other launches. @param {{ storage: Storage }} options */
export function attachVersions({ storage }) {
  store = storage;
  loading = storage.getItem(storageKey).then(raw => {
    const recent = [...found];
    found.clear();
    for (const [videoId, entry] of JSON.parse(raw ?? '[]')) {
      if (typeof videoId === 'string' && entry && (entry.song === null || typeof entry.song?.id === 'string')) found.set(videoId, entry);
    }
    // What was found while this was read is newer.
    for (const [videoId, entry] of recent) put(videoId, entry);
  }).catch(() => {});
  return loading;
}

/** Forgets everything, as a new installation. What is stored is erased apart (eraseData.js). */
export function forgetVersions() {
  clearTimeout(saveTimer);
  store = null;
  found.clear();
  asking.clear();
  albums.clear();
  loading = Promise.resolve();
  hurried = 0;
}

/** Whether it is known what is heard of a video. @param {string} videoId */
function isKnown(videoId) {
  const entry = found.get(videoId);
  return Boolean(entry && (entry.song || entry.own || entry.at > Date.now() - againAfter));
}

/** Whether a song may be the sound of a video: the catalogue says that it is, or says nothing. @param {any} track */
const mayBeVideo = track => !isOfRecord(track) && !track.live && Boolean(track.title && track.artist) && !track.metadataPending;

/** The video of YouTube Music whose sound is the one of a song: the one of its record, once it is known, or its own. Null for a song of another catalogue. */
export function heardVideoId(track) {
  const own = youtubeVideoId(track);
  if (!own) return null;
  const entry = found.get(own);
  if (!entry) return track.heardId ?? own;
  return entry.song && !entry.own ? entry.song.id : own;
}

/**
 * A song as it is heard: when that is the one of its record, with its title, its credits, its length and its cover, and `heardId`,
 * the video of YouTube Music that sounds. Any other, untouched.
 * @template T @param {T} track @returns {T}
 */
export function asHeard(track) {
  const given = /** @type {any} */ (track);
  const own = youtubeVideoId(given);
  const entry = own ? found.get(own) : null;
  if (!entry) return track;
  // The listener went back to the video: its length is said by the player.
  if (!entry.song || entry.own) return given.heardId ? { ...given, heardId: undefined, duration: undefined } : track;
  if (given.heardId === entry.song.id) return track;
  const { id, cover, ...details } = entry.song;
  const said = Object.fromEntries(Object.entries(details).filter(([, value]) => value != null));
  return keepCover({ ...given, ...said, heardId: id }, cover ? artworkFrom({ thumbnails: [{ url: cover + '=w544-h544-l90-rj' }] }) : null);
}

/** Looks for the song of a video in the catalogue. @param {any} track @param {{ fetchImpl?: typeof fetch }} options */
async function look(track, options) {
  const own = /** @type {string} */ (youtubeVideoId(track));
  let video = track;
  if (!track.musicVideoType) {
    // Of a song of the library nobody says what it is: the catalogue does, and how it calls it.
    const [answer] = await getSongs([own], options);
    if (answer && isOfRecord(answer)) {
      learn(own, null);
      tell();
      return;
    }
    if (answer) video = { ...track, ...answer };
  }
  const { entries } = await searchMusic(videoQuery(video), 'songs', options);
  hurried = 0;
  // It is among the songs itself: then it is the one of its record.
  learn(own, entries.some(entry => entry.externalId === own) ? null : songOfVideo(video, entries));
  tell();
}

/** What `job` takes, but no more than `wait` and only until `signal`. @param {Promise<unknown>} job @param {Options} options */
function within(job, { signal, wait = patience }) {
  if (hurried > Date.now()) return Promise.resolve();
  return new Promise(resolve => {
    const stop = after(wait, () => {
      hurried = Date.now() + impatience;
      done();
    });
    const done = () => {
      stop();
      signal?.removeEventListener?.('abort', done);
      resolve(undefined);
    };
    signal?.addEventListener?.('abort', done, { once: true });
    if (signal?.aborted) done();
    else job.then(done, done);
  });
}

/**
 * Finds what is to be heard of a song, unless it is known, and gives the video of YouTube Music that has it. It never fails: when the
 * catalogue does not answer in time, it is the video of the song, and it is looked for again the next time.
 * @param {any} track @param {Options} [options] @returns {Promise<string | null>}
 */
export async function findHeard(track, options = {}) {
  const own = youtubeVideoId(track);
  if (!own) return null;
  await loading;
  if (mayBeVideo(track) && !isKnown(own) && !options.signal?.aborted) {
    if (!asking.has(own)) {
      const { fetchImpl } = options;
      const job = (albums.get(own) ?? Promise.resolve()).then(() => (isKnown(own) ? undefined : look(track, fetchImpl ? { fetchImpl } : {})))
        .finally(() => { if (asking.get(own) === job) asking.delete(own); });
      job.catch(() => {});
      asking.set(own, job);
    }
    await within(/** @type {Promise<void>} */ (asking.get(own)), options);
  }
  return heardVideoId(track);
}

const closeLength = (a, b) => !(a > 0 && b > 0) || Math.abs(a - b) <= 2;

/**
 * The songs of an album, all at once: its page gives them by their videos, and its own list of audio (`listId`) by the songs of the
 * record, with the same titles and lengths and in the same order. Those that are not there are looked for when they are going to sound.
 * @param {string | undefined} listId @param {any[]} tracks @param {{ fetchImpl?: typeof fetch }} [options]
 */
export function learnAlbum(listId, tracks, options = {}) {
  const videos = tracks.filter(track => youtubeVideoId(track) && mayBeVideo(track) && !isKnown(/** @type {string} */ (youtubeVideoId(track))));
  if (!listId || !videos.length) return Promise.resolve();
  const ids = videos.map(track => /** @type {string} */ (youtubeVideoId(track)));
  const job = getCollectionPage('VL' + listId, options).then(page => {
    const left = page.tracks.filter(isOfRecord);
    videos.forEach((video, index) => {
      const at = left.findIndex(song => matchWords(song.title) === matchWords(video.title) && closeLength(song.duration, video.duration));
      if (at >= 0) learn(ids[index], left.splice(at, 1)[0]);
    });
    tell();
  }).catch(() => {}).finally(() => {
    for (const id of ids) if (albums.get(id) === job) albums.delete(id);
  });
  for (const id of ids) albums.set(id, job);
  return job;
}

/** The song of a video is gone from the catalogue: the video is heard, until it is looked for again. @param {any} track */
export function dropHeard(track) {
  const own = youtubeVideoId(track);
  if (!own) return;
  learn(own, null);
  tell();
}

/**
 * Which of its two recordings is heard of a song that came by its video: the one of the `record`, or the `video` if the listener wants
 * it so. Null for a song that has only one. @param {any} track @returns {'record' | 'video' | null}
 */
export function soundOf(track) {
  const entry = found.get(youtubeVideoId(track) ?? '');
  return entry?.song ? (entry.own ? 'video' : 'record') : null;
}

/** The listener wants to hear the video of a song and not its record, or the other way round. @param {any} track @param {boolean} video */
export function chooseVideo(track, video) {
  const own = youtubeVideoId(track);
  const entry = own ? found.get(own) : null;
  if (!own || !entry?.song) return;
  put(own, { at: entry.at, song: entry.song, ...(video ? { own: true } : {}) });
  tell();
}
