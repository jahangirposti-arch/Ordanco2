import { splitTitle } from '../catalog/cleanTitle.js';
import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { askSource } from './sourceHealth.js';

/**
 * Deezer's public API, with no key, knows each artist's most played songs and related artists across a
 * worldwide catalog. Ondarco uses it to choose recommendations, and as the reserve of the main catalogue
 * (catalog/providers/deezer.js). https://developers.deezer.com/api
 */
const apiBase = 'https://api.deezer.com/';
const lifetime = 6 * 60 * 60_000;
const cacheLimit = 80;
const cache = new Map();

function text(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

const abortError = () => Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });

function abortable(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const abort = () => reject(abortError());
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/**
 * What Deezer answers to a path, whole. One shared request per path, kept for a few hours unless it has to be `fresh`. A caller's
 * cancellation never cancels it for the others.
 */
export function askDeezer(path, { signal, fetchImpl = defaultFetch, fresh = false } = {}) {
  const entry = cache.get(path);
  if (!fresh && entry && entry.expiresAt > Date.now()) return abortable(entry.value, signal);
  if (!entry && cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
  const value = askSource('deezer', () => withRequestTimeout(undefined, 12_000, async deadline => {
    const response = await fetchImpl(apiBase + path, { headers: { Accept: 'application/json', 'Accept-Language': 'es' }, signal: deadline });
    if (!response.ok) throw Object.assign(new Error('No se pudo consultar el catálogo.'), { status: response.status });
    const data = await response.json();
    // Deezer reports errors, including its rate limit, with status 200 and an error object.
    if (data?.error) throw Object.assign(new Error(data.error.code === 4 ? 'El catálogo está limitando las consultas.' : 'El catálogo no pudo responder.'), { status: data.error.code === 4 ? 429 : 404 });
    return data;
  }));
  cache.set(path, { value, expiresAt: Date.now() + lifetime });
  value.catch(() => { if (cache.get(path)?.value === value) cache.delete(path); });
  return abortable(value, signal);
}

/** The list a path gives. */
async function request(path, fetchImpl, signal) {
  const data = await askDeezer(path, { signal, fetchImpl });
  if (Array.isArray(data?.data)) return data.data;
  cache.delete(path);
  throw new Error('El catálogo ha devuelto una respuesta incompleta.');
}

export function clearDeezerCache() {
  cache.clear();
}

export function normalizeDeezerArtist(raw) {
  const name = text(raw?.name);
  if (!Number.isSafeInteger(raw?.id) || !name) return null;
  // Without a portrait Deezer answers with an address that has no picture in it.
  const picture = [raw.picture_big, raw.picture_medium].find(url => typeof url === 'string' && /^https:\/\/(?!.*\/artist\/\/)/.test(url));
  return { id: raw.id, name, fans: Number(raw.nb_fan) || 0, artworkUrl: picture };
}

const defaultFetch = (...args) => globalThis.fetch(...args);

export async function searchDeezerArtists(name, { signal, fetchImpl = defaultFetch } = {}) {
  const term = text(name).slice(0, 100);
  if (!term) return [];
  const list = await request('search/artist?' + new URLSearchParams({ q: term, limit: '5' }), fetchImpl, signal);
  return list.map(normalizeDeezerArtist).filter(Boolean);
}

/** The artists most listened to in the country of the listener. */
export async function getDeezerPopularArtists({ signal, fetchImpl = defaultFetch } = {}) {
  const list = await request('chart/0/artists?limit=100', fetchImpl, signal);
  return list.map(normalizeDeezerArtist).filter(artist => artist?.artworkUrl);
}

const plainKey = value => text(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// What Deezer calls an album when it knows no better: pop, or nothing.
const vague = new Set([-1, 0, 132]);
/** The keys of the genres of albums and of what a record says of a song among the answers that are kept. */
export const albumGenreQuery = 'album-genre';
export const songFactsQuery = 'song-facts';

/** The number Deezer gives to the genre of an album, or null when it does not know the album. Of several editions, the one that says most counts. */
export async function getDeezerAlbumGenre({ title, artist }, { signal, fetchImpl = defaultFetch } = {}) {
  const name = splitTitle(title).name;
  const [wanted, by] = [plainKey(name), plainKey(artist)];
  if (!wanted || !by) return null;
  const list = await request('search/album?' + new URLSearchParams({ q: `${text(artist)} ${name}`.slice(0, 120), limit: '12' }), fetchImpl, signal);
  const same = list.filter(album => {
    const [other, whose] = [plainKey(splitTitle(album?.title).name), plainKey(album?.artist?.name)];
    return Number.isSafeInteger(album?.genre_id) && whose && (by.includes(whose) || whose.includes(by)) && (other === wanted || other.startsWith(wanted + ' '));
  });
  return (same.find(album => !vague.has(album.genre_id)) ?? same.find(album => album.genre_id > 0))?.genre_id ?? null;
}

/** Artists Deezer relates to this one, closest first. */
export async function getDeezerRelatedArtists(artistId, { signal, fetchImpl = defaultFetch, limit = 10 } = {}) {
  if (!Number.isSafeInteger(artistId)) return [];
  const list = await request(`artist/${artistId}/related?limit=${limit}`, fetchImpl, signal);
  return list.map(normalizeDeezerArtist).filter(artist => artist && artist.id !== artistId);
}
