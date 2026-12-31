import { askSource } from '../../services/sourceHealth.js';
import { countryNames } from '../countryNames.js';
import { remoteCatalogId, remotePlaceholder } from '../remoteCatalog.js';
import { stationName } from '../stationName.js';

/**
 * Live radio from the Radio Browser directory (https://www.radio-browser.info), a free, open and
 * community-maintained index of broadcaster streams. Stations broadcast under their own licences;
 * Ondarco only lists stations with a verified HTTPS stream and a public website, ordered by popularity,
 * and asks the directory for a fresh stream address each time a station starts.
 */
const defaultHosts = ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info',
  'https://fi1.api.radio-browser.info', 'https://nl1.api.radio-browser.info'];
const userAgent = 'Ondarco/1.0 (fm.folio.listener)';
const pageSize = 30;
const hostDeadline = 6000;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Genre filters, mapped to the directory's (mostly English) tags. */
export const radioGenres = Object.freeze([
  { id: 'pop', label: 'Pop' }, { id: 'rock', label: 'Rock' }, { id: 'dance', label: 'Dance' },
  { id: 'hits', label: 'Éxitos' }, { id: 'jazz', label: 'Jazz' }, { id: 'classical', label: 'Clásica' },
  { id: 'latin', label: 'Latina' }, { id: 'hip hop', label: 'Hip-hop' }, { id: 'electronic', label: 'Electrónica' },
  { id: 'oldies', label: 'Clásicos' }, { id: 'news', label: 'Noticias' },
]);

function text(value, limit = 160) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
}

function secureUrl(value) {
  try {
    const url = new URL(text(value, 2048));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function webUrl(value) {
  try {
    const url = new URL(text(value, 1024));
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function colorFor(seed) {
  let hash = 0;
  for (const char of seed) hash = (hash * 33 + char.charCodeAt(0)) % 360;
  return { color: `hsl(${hash}, 34%, 46%)`, ink: `hsl(${hash}, 40%, 18%)` };
}

function capitalize(value) {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

/** The two-letter region of the device locale, used for "stations near you". */
export function localeCountry(locale) {
  const match = /[-_]([A-Z]{2})(?:\b|[-_@])/.exec(typeof locale === 'string' ? locale : '');
  return match ? match[1] : null;
}

/** Keep a station only when it can be played safely and traced to a broadcaster. */
export function normalizeStation(raw) {
  if (!raw || typeof raw.stationuuid !== 'string' || !uuidPattern.test(raw.stationuuid)) return null;
  if (raw.lastcheckok !== 1 && raw.lastcheckok !== true) return null;
  const stream = secureUrl(raw.url_resolved) ?? secureUrl(raw.url);
  const homepage = webUrl(raw.homepage);
  const name = stationName(text(raw.name, 240)).slice(0, 120);
  if (!stream || !homepage || !name) return null;
  const uuid = raw.stationuuid.toLowerCase();
  const tags = text(raw.tags, 400).split(',').map(tag => tag.trim()).filter(tag => tag && tag.length <= 32).slice(0, 6);
  const codec = text(raw.codec, 16).toUpperCase();
  const bitrate = Number.isFinite(Number(raw.bitrate)) && Number(raw.bitrate) > 0 ? Math.round(Number(raw.bitrate)) : 0;
  const countryCode = text(raw.countrycode, 2).toUpperCase() || undefined;
  // As it is said in the app: the player shows it where a song has its artist.
  const country = countryNames[countryCode] ?? text(raw.country, 60);
  const format = [codec && codec !== 'UNKNOWN' ? codec : '', bitrate ? `${bitrate} kbps` : ''].filter(Boolean).join(' · ');
  return {
    id: `radio:${uuid}`,
    providerId: 'radio',
    kind: 'station',
    live: true,
    title: name,
    artist: country || 'Radio en directo',
    genre: tags[0] ? capitalize(tags[0]) : undefined,
    tags,
    country,
    countryCode,
    language: text(raw.language, 80) || undefined,
    homepage,
    creditUrl: homepage,
    streamUrl: stream,
    artworkUrl: secureUrl(raw.favicon) ?? undefined,
    ...colorFor(uuid),
    availability: 'live',
    isPlayable: true,
    streamFormatLabel: format || undefined,
    popularity: Number(raw.clickcount) || 0,
  };
}

/** Normalize a page of stations, dropping duplicates that the directory lists under several entries. */
export function normalizeStations(list) {
  const seen = new Set();
  const stations = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const station = normalizeStation(raw);
    if (!station) continue;
    const key = station.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    if (seen.has(key) || seen.has(station.id)) continue;
    seen.add(key);
    seen.add(station.id);
    stations.push(station);
  }
  return stations;
}

export function createRadioProvider({ fetchImpl = (...args) => globalThis.fetch(...args), hosts = defaultHosts, countryCode = null } = {}) {
  let preferred = 0;

  /** Of its servers, the first that answers: the source is down when none does. */
  const request = (path, params, signal) => askSource('radio', () => askHosts(path, params, signal), () => signal?.aborted);

  async function askHosts(path, params, signal) {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    let failure;
    for (let attempt = 0; attempt < hosts.length; attempt++) {
      const index = (preferred + attempt) % hosts.length;
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener?.('abort', abort, { once: true });
      const timer = setTimeout(abort, hostDeadline);
      try {
        if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });
        const response = await fetchImpl(hosts[index] + path + query, {
          signal: controller.signal, headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        });
        if (!response.ok) throw new Error(`Las emisoras no se pudieron consultar (${response.status}).`);
        const data = await response.json();
        preferred = index;
        return data;
      } catch (error) {
        if (signal?.aborted) throw error;
        failure = error;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener?.('abort', abort);
      }
    }
    throw failure ?? new Error('Las emisoras no están disponibles ahora.');
  }

  async function stations(params, signal, offset = 0) {
    const list = await request('/json/stations/search', {
      hidebroken: 'true', is_https: 'true', order: 'clickcount', reverse: 'true',
      limit: String(pageSize), offset: String(offset), ...params,
    }, signal);
    return { tracks: normalizeStations(list), nextOffset: Array.isArray(list) && list.length === pageSize ? offset + pageSize : null };
  }

  return Object.freeze({
    id: 'radio',
    name: 'Radio en directo',
    /** The smallest question there is, to know whether the directory answers. @param {AbortSignal} [signal] */
    ask: signal => request('/json/stations/topclick/1', null, signal),
    genres: radioGenres,
    countryCode,
    searchTimeout: 14000,
    capabilities: Object.freeze({
      playback: true, backgroundPlayback: true, streaming: true, live: true, search: true, downloads: false,
    }),
    searchTracks(query, signal, offset = 0) {
      const name = text(query, 120);
      return name ? stations({ name }, signal, offset) : stations(countryCode ? { countrycode: countryCode } : {}, signal, offset);
    },
    /** Popular stations in the listener's country, or worldwide when the locale has no region. */
    latest(signal, offset = 0) {
      return stations(countryCode ? { countrycode: countryCode } : {}, signal, offset);
    },
    trending({ genre, offset = 0 } = {}, signal) {
      const tag = text(genre, 32).toLowerCase();
      return stations(tag ? { tag } : {}, signal, offset);
    },
    async getTracks(ids, signal) {
      const requested = [...new Set(ids)].filter(id => remoteCatalogId(id) === 'radio');
      if (!requested.length) return [];
      const list = await request('/json/stations/byuuid', { uuids: requested.map(id => id.slice(6)).join(',') }, signal);
      const byId = new Map(normalizeStations(list).map(station => [station.id, station]));
      return requested.map(id => byId.get(id) ?? remotePlaceholder(id, false));
    },
    async resolvePlayback(track, signal) {
      if (remoteCatalogId(track.id) !== 'radio') throw new Error('La emisora no es válida.');
      // The directory returns the current stream address and counts the listen for the station's ranking.
      const result = await request(`/json/url/${track.id.slice(6)}`, null, signal).catch(() => null);
      const uri = secureUrl(result?.url) ?? secureUrl(track.streamUrl);
      if (!uri) throw new Error('Esta emisora no ofrece una emisión segura en este momento.');
      return { uri, format: track.streamFormatLabel ?? 'Directo', lossless: false };
    },
  });
}

function deviceCountry() {
  try {
    return localeCountry(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return null;
  }
}

export const radioProvider = createRadioProvider({ countryCode: deviceCountry() });
