import { withRequestTimeout } from '../catalog/requestTimeout.js';

/**
 * What the app reads from its own repository, so that it can be put right from outside, without a new version: who it says it
 * is to the main catalogue when that one stops answering who it was, other places where songs can sound, and a notice. The file
 * is `remote/lifeline.json`, and `remote/README.md` says what goes in it.
 *
 * It is only data. Nothing of it is run, every address is a public https one, and whatever is not as expected is left out: a
 * file with a mistake leaves the app as it came.
 *
 * @typedef {{ name: string, id: number, version: string, userAgent: string, context: Record<string, string | number | boolean>, unchecked?: boolean }} AudioClient
 * @typedef {{ id: string, name: string, search: string, list: string, milliseconds: boolean, stream: string | null, link: string | null,
 *   fields: { title: string, artist: string, duration: string, stream: string | null, id: string | null } }} OpenSource
 * @typedef {{ off: boolean, music: string | null, audio: readonly AudioClient[] | null, sources: readonly OpenSource[],
 *   notice: { id: string, text: string } | null, addresses: readonly string[] }} Lifeline
 * @typedef {{ getItem: (key: string) => Promise<string | null>, setItem: (key: string, value: string) => Promise<unknown> }} Storage
 */

const repository = 'jahangirposti-arch/Ordanco2';
const file = 'remote/lifeline.json';
export const lifelineAddresses = Object.freeze([
  `https://raw.githubusercontent.com/${repository}/main/${file}`,
  `https://cdn.jsdelivr.net/gh/${repository}@main/${file}`,
]);

const storageKey = 'folio.lifeline.v1';
const heaviest = 64_000;
const routine = 12 * 3600_000;
const urgent = 10 * 60_000;
const patience = 4000;

/** The app as it came. @type {Lifeline} */
const untouched = Object.freeze({ off: false, music: null, audio: null, sources: Object.freeze([]), notice: null, addresses: Object.freeze([]) });

/** @param {unknown} value @param {number} limit */
const line = (value, limit) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '');
/** @param {unknown} value @param {RegExp} pattern */
const like = (value, pattern) => (typeof value === 'string' && pattern.test(value) ? value : null);
/** @param {unknown} value @param {number} most @returns {any[]} */
const listOf = (value, most) => (Array.isArray(value) ? value.slice(0, most) : []);
/** @param {unknown} value @returns {value is Record<string, any>} */
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// A name of the public network right after https://, without a user, a port or a number for an address.
const publicHost = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?!(?:local|internal|localhost|home|lan)(?:[/?#]|$))[a-z]{2,24}(?=[/?#]|$)/i;

/** An address anybody can open, or null. @param {unknown} value */
export function publicAddress(value) {
  return typeof value === 'string' && value.length <= 600 && !/[\s\\<>"]/.test(value) && publicHost.test(value) ? value : null;
}

const versionPattern = /^\d[\d.]{0,31}$/;
const fieldPath = /^[\w$-]{1,40}(?:\.[\w$-]{1,40}){0,7}$/;
// What the app itself says of each request is not for the file to say.
const ownContext = new Set(['clientName', 'clientVersion', 'userAgent', 'visitorData', 'hl', 'gl']);

/** @param {any} raw @returns {AudioClient | null} */
function readClient(raw) {
  const name = like(raw?.name, /^[A-Z][A-Z0-9_]{1,39}$/);
  const version = like(raw?.version, versionPattern);
  const userAgent = line(raw?.userAgent, 300);
  if (!name || !version || !userAgent || !Number.isInteger(raw.id) || raw.id < 1 || raw.id > 9999) return null;
  const context = Object.fromEntries(Object.entries(isRecord(raw.context) ? raw.context : {})
    .filter(([key, value]) => /^[a-zA-Z]{1,40}$/.test(key) && !ownContext.has(key)
      && (typeof value === 'boolean' || Number.isFinite(value) || (typeof value === 'string' && value.length <= 80))).slice(0, 16));
  return { name, id: raw.id, version, userAgent, context, ...(raw.unchecked === true ? { unchecked: true } : {}) };
}

/** @param {any} raw @returns {OpenSource | null} */
function readSource(raw) {
  const id = like(raw?.id, /^[a-z0-9-]{1,32}$/);
  const name = line(raw?.name, 40);
  const search = publicAddress(raw?.search);
  const fields = isRecord(raw?.fields) ? raw.fields : {};
  /** @param {string} key */
  const field = key => like(fields[key], fieldPath);
  const [title, artist, duration, direct, key] = ['title', 'artist', 'duration', 'stream', 'id'].map(field);
  const stream = publicAddress(raw?.stream);
  if (!id || !name || !search || !/\{(?:query|title)\}/.test(search) || !title || !artist || !duration) return null;
  if (!direct && !(key && stream?.includes('{id}'))) return null;
  return { id, name, search, list: like(raw.list, fieldPath) ?? '', milliseconds: raw.milliseconds === true, stream: direct ? null : stream, link: like(raw.link, fieldPath),
    fields: { title, artist, duration, stream: direct, id: key } };
}

/** What a file says, or null when it is not one of the app. @param {any} raw @returns {Lifeline | null} */
export function readLifeline(raw) {
  if (!isRecord(raw) || raw.schema !== 1) return null;
  const youtube = isRecord(raw.youtube) ? raw.youtube : {};
  const audio = /** @type {AudioClient[]} */ (listOf(youtube.audio, 8).map(readClient).filter(Boolean));
  const noticeId = like(raw.notice?.id, /^[\w.-]{1,40}$/);
  const noticeText = line(raw.notice?.text, 240);
  return {
    off: youtube.off === true,
    music: like(youtube.music, versionPattern),
    audio: audio.length ? audio : null,
    sources: /** @type {OpenSource[]} */ (listOf(raw.sources, 6).map(readSource).filter(Boolean)),
    notice: noticeId && noticeText ? { id: noticeId, text: noticeText } : null,
    addresses: /** @type {string[]} */ (listOf(raw.addresses, 4).map(publicAddress).filter(Boolean)),
  };
}

let current = untouched;
let said = '';
let checkedAt = 0;
/** @type {Storage | null} */
let store = null;
/** @type {Promise<boolean> | null} */
let asking = null;
/** @type {Set<() => void>} */
const listeners = new Set();

/** What is known now. The same object for as long as nothing changes. */
export const lifeline = () => current;

/** Told each time something of it changes. @param {() => void} listener */
export function onLifeline(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** @param {any} raw @returns {boolean | null} whether it changes what was known, or null if it is not a file of the app */
function take(raw) {
  const next = readLifeline(raw);
  if (!next) return null;
  const text = JSON.stringify(next);
  if (text === said) return false;
  // The first file that says nothing new leaves the app as it came.
  const news = text !== JSON.stringify(said ? current : untouched);
  current = next;
  said = text;
  if (news) listeners.forEach(listener => listener());
  return news;
}

/** Whether the app may ask for the file: from when it opens (youtubeSession.js), and never in a test that did not ask for it. */
export const hasLifeline = () => store !== null;

/**
 * Reads the file again, unless it was read less than `every` ago. True when it brought something the app did not know, and what
 * failed is worth trying again. It never fails: without an answer everything stays as it was.
 * @param {{ every?: number, fetchImpl?: typeof fetch }} [options]
 */
export function refreshLifeline({ every = urgent, fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  if (asking) return asking;
  if (!store || Date.now() - checkedAt < every) return Promise.resolve(false);
  const kept = store;
  asking = (async () => {
    checkedAt = Date.now();
    for (const address of [...new Set([...current.addresses, ...lifelineAddresses])]) {
      try {
        const text = await withRequestTimeout(undefined, patience, async deadline => {
          const response = await fetchImpl(address, { headers: { Accept: 'application/json' }, signal: deadline });
          return response.ok ? response.text() : '';
        });
        if (!text || text.length > heaviest || store !== kept) continue;
        const raw = JSON.parse(text);
        const news = take(raw);
        if (news === null) continue;
        kept.setItem(storageKey, JSON.stringify({ at: checkedAt, raw })).catch(() => {});
        return news;
      } catch {
        // The next address may answer.
      }
    }
    return false;
  })();
  asking.finally(() => { asking = null; });
  return asking;
}

/** Plugs in the storage of the device: what was read last time is there from the start, and it is looked at again twice a day. @param {{ storage: Storage, fetchImpl?: typeof fetch }} options */
export async function attachLifeline({ storage, fetchImpl }) {
  store = storage;
  try {
    const kept = JSON.parse(await storage.getItem(storageKey) ?? 'null');
    if (kept && store === storage) {
      take(kept.raw);
      checkedAt = Math.min(Number(kept.at) || 0, Date.now());
    }
  } catch {
    // A damaged copy is read again from the repository.
  }
  // Not waited for: the app works with what it has.
  refreshLifeline({ every: routine, ...(fetchImpl ? { fetchImpl } : {}) });
}

/** As it came, and without anywhere to keep anything. */
export function detachLifeline() {
  store = null;
  current = untouched;
  said = '';
  checkedAt = 0;
}
