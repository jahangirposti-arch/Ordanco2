import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { askSource } from './sourceHealth.js';

/** The first part of the query key of a song's lyrics; the copy kept on the device (queryPersistence.js) finds them by it. */
export const lyricsQuery = 'lyrics:v2';
/**
 * What the lyrics of a song are kept under. They go with what sounds: the song of a record and its video are not sung at the same moments.
 * @param {{ id: string, heardId?: string }} track
 */
export const lyricsKey = track => [lyricsQuery, track.heardId ? 'youtube:' + track.heardId : track.id];
const endpoint = 'https://lrclib.net/api/search';
// LRCLIB asks clients to say who they are; nothing about the listener is sent.
const headers = { 'Lrclib-Client': 'Ondarco', Accept: 'application/json' };
const timestamp = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
// Enhanced LRC times each word as well: <00:12.34>word.
const wordStamp = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/g;

/** @param {string} minutes @param {string} seconds */
const stampTime = (minutes, seconds) => Number(minutes) * 60 + Number(seconds.replace(':', '.'));

/**
 * The words of a line with the moment each one is sung, when the file has them; null otherwise.
 * @param {string} raw the line without its own timestamps
 * @returns {{ text: string, words: LyricWord[] | null }}
 */
function timedWords(raw) {
  const stamps = [...raw.matchAll(wordStamp)];
  if (!stamps.length) return { text: raw.trim(), words: null };
  /** @type {LyricWord[]} */
  const words = [];
  stamps.forEach((stamp, index) => {
    const start = /** @type {number} */ (stamp.index) + stamp[0].length;
    const end = stamps[index + 1]?.index ?? raw.length;
    const text = raw.slice(start, end).replace(/\s+/g, ' ');
    const time = stampTime(stamp[1], stamp[2]);
    if (text.trim() && Number.isFinite(time)) words.push({ time, text });
  });
  const text = raw.replace(wordStamp, '').replace(/\s+/g, ' ').trim();
  if (!words.length) return { text, words: null };
  words[0].text = words[0].text.trimStart();
  words[words.length - 1].text = words[words.length - 1].text.trimEnd();
  return { text, words };
}

/**
 * @typedef {{ time: number, text: string }} LyricWord
 * @typedef {{ time: number, text: string, words?: LyricWord[] }} LyricLine
 * @typedef {{ lines: LyricLine[], plain?: string }} SyncedLyrics
 */

/**
 * Lines of an LRC file, in order of time. A line may carry several timestamps (a chorus); an empty line marks an
 * instrumental break. Metadata tags such as [ar:…] and [offset:…] are skipped, though the offset is applied. Words timed one
 * by one (enhanced LRC) come with their own times; a chorus repeated at another moment moves them with it.
 * @param {string} text
 * @returns {LyricLine[]}
 */
export function parseLrc(text) {
  if (typeof text !== 'string') return [];
  const offset = Number(/\[offset:\s*([+-]?\d+)\s*\]/i.exec(text)?.[1] ?? 0) / 1000;
  /** @type {LyricLine[]} */
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(timestamp)];
    if (!stamps.length) continue;
    const { text: words, words: timed } = timedWords(raw.replace(timestamp, ''));
    const first = stampTime(stamps[0][1], stamps[0][2]);
    for (const stamp of stamps) {
      const at = stampTime(stamp[1], stamp[2]);
      const time = at - offset;
      if (!Number.isFinite(time)) continue;
      /** @type {LyricLine} */
      const line = { time: Math.max(0, time), text: words };
      if (timed) line.words = timed.map(word => ({ text: word.text, time: Math.max(0, word.time + at - first - offset) }));
      lines.push(line);
    }
  }
  lines.sort((a, b) => a.time - b.time);
  // Consecutive breaks say nothing more than one.
  return lines.filter((line, index) => line.text || lines[index - 1]?.text);
}

/**
 * The line sung at `seconds`: the last one that has started, or -1 before the first.
 * @param {LyricLine[]} lines
 * @param {number} seconds
 */
export function lineAt(lines, seconds) {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (lines[middle].time <= seconds) {
      found = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  return found;
}

const normalize = (/** @type {unknown} */ value) => String(value ?? '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\s*[([][^)\]]*(?:feat|ft\.|with|remaster|version|versión|live|en vivo)[^)\]]*[)\]]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Timed lyrics for a song from LRCLIB, in a single request: the candidate with the same title and artist whose length
 * is closest to the song's (within 4 s when both are known). Null when there are none.
 * @param {{ title?: string, artist?: string, duration?: number }} track
 * @param {{ signal?: AbortSignal, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<SyncedLyrics | null>}
 */
export async function getSyncedLyrics(track, { signal, fetchImpl = fetch } = {}) {
  const title = track?.title?.trim();
  const artist = track?.artist?.split(/\s*(?:,|&|\s+y\s+|\s+x\s+|\bfeat\.?|\bft\.?)\s*/i)[0]?.trim();
  if (!title || !artist) return null;
  const url = `${endpoint}?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`;
  const results = await askSource('lrclib', async () => {
    const response = await withRequestTimeout(signal, 8000, timed => fetchImpl(url, { headers, signal: timed }));
    if (response.status === 404) return null;
    if (!response.ok) throw Object.assign(new Error('No se pudo cargar la letra.'), { status: response.status });
    return response.json();
  }, () => signal?.aborted);
  if (!Array.isArray(results)) return null;
  const wanted = normalize(title);
  const length = Number(track.duration) > 0 ? Number(track.duration) : null;
  const candidates = results
    .filter(item => item && !item.instrumental && (item.syncedLyrics || item.plainLyrics))
    .filter(item => normalize(item.trackName) === wanted || normalize(item.trackName).startsWith(wanted))
    .filter(item => !length || !(item.duration > 0) || Math.abs(item.duration - length) <= 4)
    .sort((a, b) => Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics))
      || (length ? Math.abs((a.duration ?? length) - length) - Math.abs((b.duration ?? length) - length) : 0));
  const best = candidates[0];
  if (!best) return null;
  const lines = parseLrc(best.syncedLyrics);
  return { lines, plain: best.plainLyrics?.trim() || undefined };
}

/**
 * The lyrics of a song from the first of two sources that has them: `timed` (LRCLIB) before `plain` (the catalog's own
 * text). Null means that both answered and neither has any. When one could not be asked, that is a failure and not an
 * absence, so it is thrown: the listener is told so and can try again.
 * @param {{ timed: () => Promise<SyncedLyrics | null>, plain: () => Promise<{ text: string } | null>, signal?: AbortSignal }} sources
 * @returns {Promise<SyncedLyrics | null>}
 */
export async function findLyrics({ timed, plain, signal }) {
  /** @type {unknown} */
  let failure = null;
  /** @template T @param {() => Promise<T | null>} source @returns {Promise<T | null>} */
  const ask = async source => {
    try {
      return await source();
    } catch (error) {
      if (signal?.aborted) throw error;
      failure ??= error;
      return null;
    }
  };
  const synced = await ask(timed);
  if (synced?.lines.length) return synced;
  const words = await ask(plain);
  if (words?.text) return { lines: [], plain: words.text };
  if (synced?.plain) return synced;
  if (failure) throw failure;
  return null;
}
