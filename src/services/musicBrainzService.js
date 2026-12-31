import { version } from '../../package.json';
import { appName } from '../app/branding.js';
import { relationLabel } from './artistRelations.js';
import { recordingCredits } from './recordingCredits.js';
import { askSource } from './sourceHealth.js';
import { after } from './steadyTimer.js';

/**
 * MusicBrainz is the metadata source for recordings, artists and albums (release groups).
 * It never provides audio: playable sources are matched separately by audioSourceService.
 *
 * MusicBrainz needs no API key. It asks every client for one request per second and a User-Agent that
 * identifies the application, ideally with a contact (https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting).
 * All calls share one queue here.
 *
 * It is also full very often, and then it turns away part of what it is asked, whoever asks (HTTP 503, "Retry-After: 1"): most of
 * the searches and nearly half of the rest. That is not a failure, but a "come back in a second": each question is asked again, at the
 * pace it says, until it is answered or its `patience` is over.
 */
const apiBase = 'https://musicbrainz.org/ws/2/';
const coverBase = 'https://coverartarchive.org/';
const spacing = 1100;
const timeout = 10_000;
const patience = 20_000;
const searchTtl = 10 * 60_000;
const detailTtl = 24 * 60 * 60_000;
const cacheLimit = 300;
const appIdentifier = 'fm.folio.listener';
const mbidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @typedef {object} Question
 * @property {() => Promise<any>} ask Asks it once.
 * @property {number} patience How long it is asked again when the service is full, from the first time it is.
 * @property {number} [until] When it is given up.
 * @property {number} waiting How many are waiting for the answer.
 * @property {AbortController} over Nobody is.
 * @property {Promise<any>} answer
 * @property {(value: any) => void} [resolve]
 * @property {(error: Error) => void} [reject]
 */

const cache = new Map();
/** @type {Map<string, Question>} */
const inFlight = new Map();
/** What waits for its turn, one at a time. What is turned away goes to the back. @type {Question[]} */
const line = [];
let working = false;
let nextSlot = 0;

/** Optional public e-mail or HTTPS URL for the maintainer, set in EXPO_PUBLIC_MUSICBRAINZ_CONTACT. */
export function contactAddress(value = process.env.EXPO_PUBLIC_MUSICBRAINZ_CONTACT) {
  const contact = typeof value === 'string' ? value.trim() : '';
  if (!contact || !/^[\x21-\x7e]+$/.test(contact) || /[<>()[\]{}\\]/.test(contact)) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return contact;
  try {
    const url = new URL(contact);
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password ? contact : null;
  } catch {
    return null;
  }
}

/** Native apps, and that of Windows, can always query MusicBrainz; browsers cannot set the User-Agent it asks for. */
export function isMusicBrainzConfigured() {
  return process.env.EXPO_OS !== 'web' || Boolean(globalThis.ondarco);
}

export function musicBrainzHasContact() {
  return Boolean(contactAddress());
}

/** The User-Agent format MusicBrainz documents: "Application/version ( contact )", or the app identifier without one. */
export function musicBrainzUserAgent() {
  return `${appName}/${version} ( ${contactAddress() ?? appIdentifier} )`;
}

export function isMbid(value) {
  return typeof value === 'string' && mbidPattern.test(value);
}

const busyMessage = 'Hay demasiadas consultas a la vez. Inténtalo en un momento.';

export class MusicBrainzError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'MusicBrainzError';
    this.status = status;
  }
}

/** The service is full, or asks for a rest. The question has already been asked again as long as it was worth it. */
export const isBusy = error => error?.status === 429 || error?.status === 503;

function remember(key, value, ttl) {
  if (!cache.has(key) && cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expiresAt: Date.now() + ttl });
}

function abortError() {
  return Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });
}

/** Reject after `ms` even if the underlying request never settles, so one stalled call cannot block the queue. */
function withDeadline(promise, ms) {
  let stop;
  const deadline = new Promise((_, reject) => { stop = after(ms, () => reject(abortError())); });
  return Promise.race([promise, deadline]).finally(() => stop());
}

/** How long it asks to be left alone, in milliseconds. */
function restOf(response) {
  const seconds = Number(response.headers?.get?.('retry-after'));
  return Math.max(spacing, seconds > 0 ? seconds * 1000 : 0);
}

/** One request, with its time limit. What is turned away says in `rest` when it can come back. */
async function send(key, { over, fresh, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  over.signal.addEventListener('abort', abort, { once: true });
  const stop = after(timeoutMs, abort);
  try {
    const response = await withDeadline(fetchImpl(apiBase + key, {
      ...(fresh ? { cache: 'no-store' } : {}),
      headers: { ...(fresh ? { 'Cache-Control': 'no-cache' } : {}), 'User-Agent': musicBrainzUserAgent(), Accept: 'application/json' }, signal: controller.signal,
    }), timeoutMs + 1000);
    if (response.status === 429 || response.status === 503) throw Object.assign(new MusicBrainzError(busyMessage, response.status), { rest: restOf(response) });
    if (response.status === 404) throw new MusicBrainzError('El catálogo no tiene esta ficha.', 404);
    if (!response.ok) throw new MusicBrainzError('No se pudo consultar el catálogo.', response.status);
    return await withDeadline(response.json(), timeoutMs);
  } finally {
    stop();
    over.signal.removeEventListener('abort', abort);
  }
}

/** Asks what is in the line, one thing at a time and a second apart, until there is nothing left. */
async function work() {
  if (working) return;
  working = true;
  for (let question = line.shift(); question; question = line.shift()) {
    // Its turn would come when it is no longer waited for: that is known now.
    if (nextSlot > (question.until ?? Date.now() + question.patience)) {
      question.reject(new MusicBrainzError(busyMessage, 503));
      continue;
    }
    const wait = nextSlot - Date.now();
    if (wait > 0) await new Promise(resolve => { after(wait, () => resolve(undefined)); });
    if (question.over.signal.aborted) continue;
    nextSlot = Date.now() + spacing;
    question.until ??= Date.now() + question.patience;
    try {
      question.resolve(await question.ask());
    } catch (error) {
      if (error?.rest) nextSlot = Math.max(nextSlot, Date.now() + error.rest);
      if (error?.rest && nextSlot <= question.until && !question.over.signal.aborted) line.push(question);
      else question.reject(error);
    }
  }
  working = false;
}

/** The answer of a question that others may be waiting for too: it is only called off when nobody is. */
function join(question, signal) {
  question.waiting++;
  return new Promise((resolve, reject) => {
    const leave = () => {
      question.waiting--;
      if (!question.waiting) question.over.abort();
      reject(abortError());
    };
    signal?.addEventListener?.('abort', leave, { once: true });
    question.answer.then(resolve, reject).finally(() => signal?.removeEventListener?.('abort', leave));
  });
}

/**
 * Queue a GET to the MusicBrainz web service. Identical requests share one network call, answers
 * are cached, and the queue never sends more than one request per second.
 */
export function musicBrainzRequest(path, params = {}, {
  signal, ttl = detailTtl, fresh = false, fetchImpl = (...args) => globalThis.fetch(...args), timeoutMs = timeout, patienceMs = patience,
} = {}) {
  if (!isMusicBrainzConfigured()) return Promise.reject(new MusicBrainzError('Las fichas no se pueden consultar aquí.'));
  if (signal?.aborted) return Promise.reject(abortError());
  const query = new URLSearchParams({ ...params, fmt: 'json' }).toString();
  const key = `${path}?${query}`;
  const cached = cache.get(key);
  if (!fresh && cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  const shared = fresh ? null : inFlight.get(key);
  if (shared && !shared.over.signal.aborted) return join(shared, signal);

  const over = new AbortController();
  /** @type {Question} */
  const question = { ask: () => send(key, { over, fresh, fetchImpl, timeoutMs }), patience: patienceMs, waiting: 0, over, answer: Promise.resolve() };
  // How it went is noted once, when it is over: being turned away and answered a second later is an answer.
  question.answer = askSource('musicbrainz', () => new Promise((resolve, reject) => {
    question.resolve = resolve;
    question.reject = reject;
    over.signal.addEventListener('abort', () => reject(abortError()), { once: true });
  }), () => over.signal.aborted).then(data => {
    if (!fresh) remember(key, data, ttl);
    return data;
  });
  if (!fresh) {
    inFlight.set(key, question);
    question.answer.catch(() => {}).finally(() => { if (inFlight.get(key) === question) inFlight.delete(key); });
  }
  line.push(question);
  work();
  return join(question, signal);
}

function text(value, limit = 200) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
}

/** "Artist feat. Other" exactly as MusicBrainz credits it. */
export function creditName(credit) {
  return Array.isArray(credit) ? credit.map(entry => `${text(entry?.name ?? entry?.artist?.name)}${entry?.joinphrase ?? ''}`).join('').trim() : '';
}

function primaryArtist(credit) {
  const first = Array.isArray(credit) ? credit[0] : null;
  return isMbid(first?.artist?.id) ? { id: first.artist.id, name: text(first.artist.name ?? first.name) } : null;
}

function year(date) {
  return typeof date === 'string' && /^[1-9]\d{3}/.test(date) ? Number(date.slice(0, 4)) : undefined;
}

/** Prefer the release group's front cover and fall back to the exact release. */
export function coverArt(releaseGroupId, releaseId) {
  const bases = [isMbid(releaseGroupId) && `${coverBase}release-group/${releaseGroupId}`,
    isMbid(releaseId) && `${coverBase}release/${releaseId}`].filter(Boolean);
  if (!bases.length) return {};
  const fronts = size => bases.map(base => `${base}/front-${size}`);
  return {
    artworkUrl: fronts(500)[0],
    artworkUrls: [...fronts(500), ...fronts(250)],
    artworkLargeUrls: [...fronts(1200), ...fronts(500)],
    thumbnailUrl: fronts(250)[0],
    thumbnailUrls: fronts(250),
  };
}

const typeLabels = { Album: 'Álbum', Single: 'Single', EP: 'EP', Broadcast: 'Emisión', Other: 'Otro',
  Live: 'En directo', Compilation: 'Recopilatorio', Soundtrack: 'Banda sonora', Remix: 'Remezclas', Demo: 'Maqueta', 'DJ-mix': 'Sesión de DJ',
  'Mixtape/Street': 'Mixtape', Interview: 'Entrevista', Spokenword: 'Palabra hablada', Audiobook: 'Audiolibro', 'Audio drama': 'Radioteatro',
  'Field recording': 'Grabación de campo' };
// The releases of an artist come in pages of 100. Each takes a second: beyond these there are only oddities.
const releasePages = 3;

function genreNames(values) {
  return (Array.isArray(values) ? values : []).filter(item => text(item?.name))
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 6).map(item => text(item.name));
}

export function normalizeRecording(raw) {
  if (!isMbid(raw?.id) || !text(raw.title)) return null;
  const release = Array.isArray(raw.releases) ? raw.releases.find(item => item?.status === 'Official') ?? raw.releases[0] : null;
  const releaseGroupId = release?.['release-group']?.id;
  const artist = primaryArtist(raw['artist-credit']);
  const isrcs = (Array.isArray(raw.isrcs) ? raw.isrcs : []).filter(code => /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code));
  return {
    id: `musicbrainz:recording:${raw.id}`,
    providerId: 'musicbrainz',
    kind: 'mb-recording',
    mbid: raw.id,
    title: text(raw.title),
    artist: creditName(raw['artist-credit']) || artist?.name || '',
    artistId: artist?.id,
    primaryArtist: artist?.name,
    duration: Number.isFinite(raw.length) && raw.length > 0 ? Math.round(raw.length / 1000) : undefined,
    releaseDate: text(raw['first-release-date'], 10) || undefined,
    releaseYear: year(raw['first-release-date']),
    genres: genreNames(raw.genres),
    album: text(release?.title) || undefined,
    releaseGroupId: isMbid(releaseGroupId) ? releaseGroupId : undefined,
    isrc: isrcs[0],
    isrcs,
    disambiguation: text(raw.disambiguation) || undefined,
    ...coverArt(releaseGroupId, release?.id),
  };
}

export function normalizeReleaseGroup(raw, fallbackArtist) {
  if (!isMbid(raw?.id) || !text(raw.title)) return null;
  const artist = primaryArtist(raw['artist-credit']) ?? fallbackArtist ?? null;
  return {
    id: `musicbrainz:release-group:${raw.id}`,
    providerId: 'musicbrainz',
    kind: 'mb-album',
    mbid: raw.id,
    title: text(raw.title),
    artist: creditName(raw['artist-credit']) || artist?.name || '',
    artistId: artist?.id,
    genres: genreNames(raw.genres),
    primaryType: raw['primary-type'] ?? undefined,
    secondaryTypes: raw['secondary-types'] ?? undefined,
    typeLabel: [raw['primary-type'], ...(raw['secondary-types'] ?? [])].filter(Boolean).map(type => typeLabels[type] ?? type).join(' · ') || 'Lanzamiento',
    releaseDate: text(raw['first-release-date'], 10) || undefined,
    releaseYear: year(raw['first-release-date']),
    ...coverArt(raw.id),
  };
}

export function normalizeArtist(raw) {
  if (!isMbid(raw?.id) || !text(raw.name)) return null;
  const life = raw['life-span'] ?? {};
  return {
    id: `musicbrainz:artist:${raw.id}`,
    providerId: 'musicbrainz',
    kind: 'mb-artist',
    mbid: raw.id,
    name: text(raw.name),
    type: raw.type ?? undefined,
    country: raw.country ?? undefined,
    area: text(raw.area?.name) || undefined,
    disambiguation: text(raw.disambiguation) || undefined,
    begin: text(life.begin, 10) || undefined,
    end: text(life.end, 10) || undefined,
    ended: life.ended === true,
    genres: genreNames(raw.genres ?? raw.tags),
  };
}


function nextOffset(data, listKey, offset, limit) {
  const count = Number(data?.count ?? data?.[`${listKey.replace(/s$/, '')}-count`]);
  const received = Array.isArray(data?.[listKey]) ? data[listKey].length : 0;
  const next = offset + received;
  return received === limit && (!Number.isFinite(count) || next < count) ? next : null;
}

export async function searchRecordings(query, signal, offset = 0) {
  const term = text(query, 120);
  if (!term) return { tracks: [], nextOffset: null };
  const data = await musicBrainzRequest('recording', { query: term, limit: '25', offset: String(offset) }, { signal, ttl: searchTtl });
  // Keep strong matches only: the search ranks every fuzzy hit, and weak ones read as noise.
  const tracks = (data.recordings ?? []).filter(item => (item.score ?? 100) >= 60 && !item.video).map(normalizeRecording).filter(Boolean);
  return { tracks, nextOffset: nextOffset(data, 'recordings', offset, 25) };
}

export async function searchReleaseGroups(query, signal, offset = 0) {
  const term = text(query, 120);
  if (!term) return { collections: [], nextOffset: null };
  const data = await musicBrainzRequest('release-group', { query: term, limit: '25', offset: String(offset) }, { signal, ttl: searchTtl });
  const collections = (data['release-groups'] ?? []).filter(item => (item.score ?? 100) >= 60).map(item => normalizeReleaseGroup(item)).filter(Boolean);
  return { collections, nextOffset: nextOffset(data, 'release-groups', offset, 25) };
}

export async function searchArtists(query, signal, offset = 0) {
  const term = text(query, 120);
  if (!term) return { creators: [], nextOffset: null };
  const data = await musicBrainzRequest('artist', { query: term, limit: '25', offset: String(offset) }, { signal, ttl: searchTtl });
  const creators = (data.artists ?? []).filter(item => (item.score ?? 100) >= 60).map(normalizeArtist).filter(Boolean);
  return { creators, nextOffset: nextOffset(data, 'artists', offset, 25) };
}

/** A recording with the records it is in and everybody who made it (recordingCredits.js). */
export async function getRecording(mbid, signal) {
  if (!isMbid(mbid)) throw new MusicBrainzError('Identificador no válido.');
  const data = await musicBrainzRequest(`recording/${mbid}`,
    { inc: 'artist-credits+releases+release-groups+isrcs+genres+artist-rels+work-rels+work-level-rels' }, { signal });
  const recording = normalizeRecording(data);
  const releases = (data.releases ?? []).filter(item => isMbid(item?.id)).slice(0, 12).map(item => ({
    id: item.id, title: text(item.title), date: text(item.date, 10) || undefined, country: item.country ?? undefined, status: item.status,
  }));
  return { ...recording, releases, credits: recordingCredits(data) };
}

/** The recordings that carry a code (ISRC): the most direct question there is about a song, and the one it nearly always answers. */
export async function recordingsByCode(isrc, signal) {
  try {
    const data = await musicBrainzRequest(`isrc/${isrc}`, { inc: 'artist-credits' }, { signal });
    return Array.isArray(data?.recordings) ? data.recordings : [];
  } catch (error) {
    if (error?.status === 404) return [];
    throw error;
  }
}

export async function getArtist(mbid, signal) {
  if (!isMbid(mbid)) throw new MusicBrainzError('Identificador no válido.');
  const data = await musicBrainzRequest(`artist/${mbid}`, { inc: 'url-rels+artist-rels+genres' }, { signal });
  const artist = normalizeArtist(data);
  const relations = Array.isArray(data.relations) ? data.relations : [];
  const related = [];
  for (const relation of relations) {
    const other = relation.artist;
    const label = relationLabel(relation.type, relation.direction);
    if (!label || !isMbid(other?.id) || other.id === mbid || related.some(item => item.mbid === other.id)) continue;
    related.push({ ...normalizeArtist(other), relation: label });
    if (related.length >= 12) break;
  }
  const url = type => relations.find(relation => relation.type === type && /^https:\/\//.test(relation.url?.resource ?? ''))?.url.resource;
  return {
    ...artist,
    related: related.filter(item => item.mbid),
    links: { homepage: url('official homepage'), wikipedia: url('wikipedia'), wikidata: url('wikidata') },
    musicBrainzUrl: `https://musicbrainz.org/artist/${mbid}`,
  };
}

/** Albums, singles and EPs of an artist, newest first. */
export async function getArtistReleaseGroups(mbid, signal) {
  if (!isMbid(mbid)) throw new MusicBrainzError('Identificador no válido.');
  const groups = [];
  for (let page = 0; page < releasePages; page++) {
    // `website-default` leaves out what is only a bootleg or a promotion, as MusicBrainz's own pages do.
    const data = await musicBrainzRequest('release-group', { artist: mbid, type: 'album|single|ep', 'release-group-status': 'website-default',
      limit: '100', ...(page ? { offset: String(groups.length) } : {}) }, { signal });
    const received = data['release-groups'] ?? [];
    groups.push(...received);
    if (!received.length || groups.length >= (data['release-group-count'] ?? 0)) break;
  }
  return groups.map(item => normalizeReleaseGroup(item, { id: mbid }))
    .filter(Boolean).sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
}

export async function getArtistRecordings(mbid, signal) {
  if (!isMbid(mbid)) throw new MusicBrainzError('Identificador no válido.');
  // Browsing recordings by artist accepts artist credits and ISRCs, not releases.
  const data = await musicBrainzRequest('recording', { artist: mbid, limit: '50', inc: 'artist-credits+isrcs' }, { signal });
  // One song is there as many times as it was recorded, written with one apostrophe or another.
  const seen = new Set();
  return (data.recordings ?? []).map(normalizeRecording).filter(item => {
    const name = item?.title.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    if (!item || item.disambiguation || seen.has(name)) return false;
    seen.add(name);
    return true;
  }).slice(0, 25);
}

/** A release group with the tracklist of its earliest official release. */
export async function getReleaseGroup(mbid, signal) {
  if (!isMbid(mbid)) throw new MusicBrainzError('Identificador no válido.');
  const group = await musicBrainzRequest(`release-group/${mbid}`, { inc: 'artist-credits+releases+genres' }, { signal });
  const album = normalizeReleaseGroup(group);
  const releases = (group.releases ?? []).filter(item => isMbid(item?.id));
  const chosen = releases.filter(item => item.status === 'Official').sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))[0] ?? releases[0];
  if (!chosen) return { ...album, tracks: [] };
  // ISRCs let each track be matched exactly to the same recording in the listener's files or a catalog.
  const release = await musicBrainzRequest(`release/${chosen.id}`, { inc: 'recordings+artist-credits+isrcs' }, { signal });
  const artwork = coverArt(mbid, chosen.id);
  const tracks = [];
  for (const medium of release.media ?? []) {
    for (const track of medium.tracks ?? []) {
      const recording = track.recording ?? {};
      if (!isMbid(recording.id)) continue;
      const credit = track['artist-credit'] ?? recording['artist-credit'] ?? release['artist-credit'];
      const artist = primaryArtist(credit);
      const length = Number.isFinite(track.length) ? track.length : recording.length;
      tracks.push({
        id: `musicbrainz:recording:${recording.id}`, providerId: 'musicbrainz', kind: 'mb-recording', mbid: recording.id,
        title: text(track.title || recording.title), artist: creditName(credit), artistId: artist?.id, primaryArtist: artist?.name,
        duration: Number.isFinite(length) && length > 0 ? Math.round(length / 1000) : undefined,
        isrcs: (Array.isArray(recording.isrcs) ? recording.isrcs : []).filter(code => /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code)),
        album: album.title, genres: album.genres, releaseGroupId: mbid, position: tracks.length + 1, ...artwork,
      });
    }
  }
  return { ...album, ...artwork, releaseId: chosen.id, tracks, musicBrainzUrl: `https://musicbrainz.org/release-group/${mbid}` };
}

/**
 * The artist's portrait from Wikimedia Commons, found through the Wikidata link MusicBrainz provides.
 * Commons images carry free licences; when there is none the profile shows the initial instead.
 */
export async function getArtistImage(wikidataUrl, signal, fetchImpl = (...args) => globalThis.fetch(...args)) {
  const entity = /wikidata\.org\/wiki\/(Q\d{1,12})$/.exec(wikidataUrl ?? '')?.[1];
  if (!entity) return null;
  const key = `wikidata:${entity}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const params = new URLSearchParams({ action: 'wbgetclaims', entity, property: 'P18', format: 'json' });
  const response = await fetchImpl(`https://www.wikidata.org/w/api.php?${params}`, {
    headers: { 'User-Agent': musicBrainzUserAgent(), Accept: 'application/json' }, signal,
  });
  if (!response.ok) return null;
  const data = await response.json();
  const file = data?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  // The file page credits the author and licence, as Commons images require.
  const name = typeof file === 'string' && file.length < 240 ? encodeURIComponent(file.replace(/ /g, '_')) : null;
  const image = name ? {
    uri: `https://commons.wikimedia.org/wiki/Special:FilePath/${name}?width=1080`,
    page: `https://commons.wikimedia.org/wiki/File:${name}`,
  } : null;
  remember(key, image, detailTtl);
  return image;
}

export const musicBrainzLinks = {
  recording: mbid => `https://musicbrainz.org/recording/${mbid}`,
  releaseGroup: mbid => `https://musicbrainz.org/release-group/${mbid}`,
  artist: mbid => `https://musicbrainz.org/artist/${mbid}`,
};

export function clearMusicBrainzCache() {
  cache.clear();
}

/** Test helper: forget cached answers and queue state. */
export function resetMusicBrainzForTests() {
  clearMusicBrainzCache();
  inFlight.clear();
  line.length = 0;
  nextSlot = 0;
}
