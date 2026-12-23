import { withRequestTimeout } from '../catalog/requestTimeout.js';

/**
 * Deezer's public API, with no key, knows each artist's most played songs and related artists across a
 * worldwide catalog. Ondarco only uses it to choose recommendations: each song is then matched to its
 * MusicBrainz recording, which the app plays, saves and remembers. https://developers.deezer.com/api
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

/** One shared request per path, kept for a few hours. A caller's cancellation never cancels it for the others. */
function request(path, fetchImpl, signal) {
  const entry = cache.get(path);
  if (entry && entry.expiresAt > Date.now()) return abortable(entry.value, signal);
  if (!entry && cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
  const value = withRequestTimeout(undefined, 12_000, async deadline => {
    const response = await fetchImpl(apiBase + path, { headers: { Accept: 'application/json' }, signal: deadline });
    if (!response.ok) throw new Error('No se pudo consultar Deezer.');
    const data = await response.json();
    // Deezer reports errors, including its rate limit, with status 200 and an error object.
    if (data?.error) throw new Error(data.error.code === 4 ? 'Deezer está limitando las consultas.' : 'Deezer no pudo responder.');
    if (!Array.isArray(data?.data)) throw new Error('Deezer ha devuelto una respuesta incompleta.');
    return data.data;
  });
  cache.set(path, { value, expiresAt: Date.now() + lifetime });
  value.catch(() => { if (cache.get(path)?.value === value) cache.delete(path); });
  return abortable(value, signal);
}

export function clearDeezerCache() {
  cache.clear();
}

/** A Deezer song with what is needed to find its MusicBrainz recording and YouTube upload. */
export function normalizeDeezerTrack(raw) {
  const title = text(raw?.title_short) || text(raw?.title);
  const primaryArtist = text(raw?.artist?.name);
  if (!Number.isSafeInteger(raw?.id) || !title || !primaryArtist) return null;
  const credits = (Array.isArray(raw.contributors) ? raw.contributors : []).map(entry => text(entry?.name)).filter(Boolean);
  const album = raw.album ?? {};
  const covers = [album.cover_big, album.cover_xl, album.cover_medium].filter(url => typeof url === 'string' && /^https:\/\//.test(url));
  return {
    deezerId: raw.id,
    deezerArtistId: Number.isSafeInteger(raw.artist.id) ? raw.artist.id : undefined,
    title,
    fullTitle: text(raw.title) || title,
    version: text(raw.title_version).replace(/^[([]|[)\]]$/g, '') || undefined,
    artist: credits.length > 1 ? [...new Set(credits)].join(' & ') : primaryArtist,
    primaryArtist,
    duration: Number.isFinite(raw.duration) && raw.duration > 0 ? raw.duration : undefined,
    album: text(album.title) || undefined,
    covers,
  };
}

export function normalizeDeezerArtist(raw) {
  const name = text(raw?.name);
  return Number.isSafeInteger(raw?.id) && name ? { id: raw.id, name, fans: Number(raw.nb_fan) || 0 } : null;
}

const defaultFetch = (...args) => globalThis.fetch(...args);

export async function searchDeezerArtists(name, { signal, fetchImpl = defaultFetch } = {}) {
  const term = text(name).slice(0, 100);
  if (!term) return [];
  const list = await request('search/artist?' + new URLSearchParams({ q: term, limit: '5' }), fetchImpl, signal);
  return list.map(normalizeDeezerArtist).filter(Boolean);
}

/** The artist's most played songs, most played first. */
export async function getDeezerTopTracks(artistId, { signal, fetchImpl = defaultFetch, limit = 25 } = {}) {
  if (!Number.isSafeInteger(artistId)) return [];
  const list = await request(`artist/${artistId}/top?limit=${limit}`, fetchImpl, signal);
  return list.map(normalizeDeezerTrack).filter(Boolean);
}

/** Artists Deezer relates to this one, closest first. */
export async function getDeezerRelatedArtists(artistId, { signal, fetchImpl = defaultFetch, limit = 10 } = {}) {
  if (!Number.isSafeInteger(artistId)) return [];
  const list = await request(`artist/${artistId}/related?limit=${limit}`, fetchImpl, signal);
  return list.map(normalizeDeezerArtist).filter(artist => artist && artist.id !== artistId);
}
