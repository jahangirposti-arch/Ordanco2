import { firstCredit } from '../services/youtubeCredit.js';

/** @typedef {import('./listeningLibrary.js').FolioTrack} FolioTrack */
/** @typedef {import('./listeningLibrary.js').HistoryEntry} HistoryEntry */
/** @typedef {{seconds: number, plays: number}} ListeningDay */
/** @typedef {Record<string, ListeningDay>} ListeningDays */
/** @typedef {{key:string, name:string, detail:string, seconds:number, plays:number}} ListeningRank */
/** @typedef {Map<string, ListeningRank>} ListeningRanks */
/** @typedef {{id?: string, kind?: string, mbid?: string, name: string, seconds: number, plays: number}} ListenedArtist */

/** @param {Date} date */
function dayKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

/** @param {unknown} value */
const amount = value => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;

/** @param {unknown} raw @returns {ListeningDays} */
export function normalizeListeningDays(raw) {
  /** @type {ListeningDays} */
  const days = {};
  if (!raw || typeof raw !== 'object') return days;
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !value || dayKey(new Date(key + 'T12:00:00')) !== key) continue;
    const seconds = amount(value.seconds);
    const plays = Math.floor(amount(value.plays));
    if (seconds || plays) days[key] = { seconds, plays };
  }
  return days;
}

/** @param {ListeningDays | undefined} days @param {number} at @param {ListeningDay} delta @param {boolean} radio */
export function addListeningDay(days = {}, at, delta, radio) {
  const seconds = amount(delta.seconds);
  const plays = radio ? 0 : Math.floor(amount(delta.plays));
  if (!seconds && !plays) return days;
  const key = dayKey(new Date(at));
  return { ...days, [key]: { seconds: (days[key]?.seconds ?? 0) + seconds, plays: (days[key]?.plays ?? 0) + plays } };
}

/** @param {Date} start @param {'day'|'week'|'month'} unit @param {number} steps */
function shift(start, unit, steps) {
  const date = new Date(start);
  if (unit === 'month') date.setMonth(date.getMonth() + steps);
  else date.setDate(date.getDate() + steps * (unit === 'week' ? 7 : 1));
  return date;
}

/** @param {ListeningDays | undefined} days @param {'day'|'week'|'month'} unit @param {number} [now] @param {number} [count] */
export function listeningPeriods(days = {}, unit, now = Date.now(), count = 6) {
  const anchor = new Date(now);
  anchor.setHours(12, 0, 0, 0);
  if (unit === 'month') anchor.setDate(1);
  if (unit === 'week') anchor.setDate(anchor.getDate() - (anchor.getDay() + 6) % 7);
  const entries = Object.entries(days);
  return Array.from({ length: count }, (_, index) => {
    const date = shift(anchor, unit, -index);
    const key = dayKey(date);
    const end = dayKey(shift(date, unit, 1));
    const totals = { seconds: 0, plays: 0 };
    for (const [day, entry] of entries) {
      if (day >= key && day < end) { totals.seconds += entry.seconds; totals.plays += entry.plays; }
    }
    return { key, at: date.getTime(), ...totals };
  });
}

/**
 * The figures of the recap: a year of listening, its music this month and the day with the most. It is this year, or
 * the last one with any music while the new one has none.
 * @param {ListeningDays} [days] @param {number} [now]
 */
export function recapTotals(days = {}, now = Date.now()) {
  const today = dayKey(new Date(now));
  const latest = Object.keys(days).filter(key => key <= today).sort().at(-1) ?? today;
  const year = latest.slice(0, 4);
  const heard = Object.entries(days).filter(([key]) => key.startsWith(year));
  const sum = (/** @type {'seconds'|'plays'} */ figure, entries = heard) => entries.reduce((total, [, day]) => total + day[figure], 0);
  const [peak] = [...heard].sort(([, a], [, b]) => b.seconds - a.seconds);
  return {
    year: Number(year), current: today.startsWith(year), yearSeconds: sum('seconds'), yearPlays: sum('plays'),
    monthSeconds: sum('seconds', heard.filter(([key]) => key.startsWith(today.slice(0, 7)))),
    peak: peak ? { key: peak[0], seconds: peak[1].seconds } : null,
  };
}

/** The same name whatever its accents, capitals and punctuation. @param {unknown} name */
export function nameKey(name) {
  const text = String(name ?? '').toLowerCase().trim();
  return text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || text;
}

const musicBrainzId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
// What a song without an artist carries in its place.
const unnamed = new Set(['artista desconocido', 'unknown artist', 'tu musica', 'varios artistas', 'various artists']);
// Whose spelling and page a joined artist keeps, best first. The last are the names of files, without an id.
const catalogs = ['youtube', 'musicbrainz', 'deezer', 'audius', ''];
/** The catalog of an artist's id. @param {string | undefined} id */
const catalogOf = id => !id ? '' : id.startsWith('musicbrainz:') ? 'musicbrainz' : id.startsWith('deezer:') ? 'deezer' : /^UC[\w-]{10,}$/.test(id) ? 'youtube' : 'audius';
/**
 * The catalog that has the page of an artist. One of the history has nothing but its id, which says it.
 * @param {{id?: string, providerId?: string}} artist
 */
export const artistCatalog = artist => artist.providerId ?? (catalogOf(artist.id) || 'audius');
/** @param {FolioTrack} track */
const artistId = track => musicBrainzId.test(track.artistId ?? '') ? 'musicbrainz:artist:' + track.artistId : track.creatorId;
/** @param {FolioTrack} track */
const artistName = track => track.primaryArtist || track.artist || '';
/** @param {FolioTrack} track */
const artistKey = track => artistId(track) || 'name:' + artistName(track);

/**
 * Who the songs of a history count for, by artistKey. An artist heard from the catalog, from MusicBrainz and from a
 * file is one artist; two of the same name in one catalog are two.
 * @param {HistoryEntry[]} history
 */
function listenedArtists(history) {
  /** @type {Map<string, ListenedArtist>} */
  const heard = new Map();
  for (const { track, seconds, plays } of history) {
    const key = artistKey(track);
    const id = artistId(track);
    const name = artistName(track);
    const artist = heard.get(key) ?? { id, ...(id?.startsWith('musicbrainz:') ? { mbid: track.artistId, kind: 'mb-artist' } : {}), name, seconds: 0, plays: 0 };
    // A credit names its main artist first, so the shortest one is the artist alone.
    if (name && (!artist.name || name.length < artist.name.length)) artist.name = name;
    artist.seconds += seconds;
    artist.plays += plays;
    heard.set(key, artist);
  }
  /** @type {Map<string, {artist: ListenedArtist, from: string[]}[]>} */
  const named = new Map();
  /** @type {Map<string, ListenedArtist>} */
  const artists = new Map();
  /** @param {ListenedArtist} artist */
  const order = artist => catalogs.indexOf(catalogOf(artist.id));
  for (const [key, artist] of [...heard].sort(([, a], [, b]) => order(a) - order(b) || b.seconds - a.seconds)) {
    const catalog = catalogOf(artist.id);
    /** @param {string} name */
    const known = name => named.get(nameKey(name))?.find(entry => !catalog || !entry.from.includes(catalog));
    // The credit of a file may list guests too; "Tyler, The Creator" is looked up whole before it is cut.
    const same = known(artist.name) ?? (catalog ? undefined : known(firstCredit(artist.name)));
    if (same) {
      same.artist.seconds += artist.seconds;
      same.artist.plays += artist.plays;
      same.from.push(catalog);
      artists.set(key, same.artist);
      continue;
    }
    if (!catalog) artist.name = firstCredit(artist.name);
    const name = nameKey(artist.name);
    if (!name || unnamed.has(name)) continue;
    named.set(name, [...named.get(name) ?? [], { artist, from: [catalog] }]);
    artists.set(key, artist);
  }
  return artists;
}

/** The artists of a history, most heard first. @param {HistoryEntry[]} history */
export function rankedArtists(history) {
  return [...new Set(listenedArtists(history).values())].sort((a, b) => b.seconds - a.seconds || b.plays - a.plays);
}

/**
 * The albums and genres of a history, most heard first. Each album comes with one of its songs (`track`), for its cover and its page: one that
 * says which album of a catalog it is, if there is any.
 * @param {HistoryEntry[]} history
 */
export function rankedListening(history) {
  const music = history.filter(({ track, seconds, plays }) => !track.id.startsWith('radio:') && (seconds || plays));
  const artists = listenedArtists(music);
  /** @type {Map<string | undefined, string>} */
  const keys = new Map();
  /** nameKey, worked out once for each name: most songs share theirs. @param {string | undefined} name */
  function keyOf(name) {
    const key = keys.get(name) ?? nameKey(name);
    keys.set(name, key);
    return key;
  }
  /** The artist of a song's album: the main one, so that its songs with guests stay in it. @param {FolioTrack} track */
  const albumArtist = track => artists.get(artistKey(track))?.name ?? track.artist ?? '';
  /** @param {FolioTrack} track */
  const albumKey = track => keyOf(track.album) + '|' + keyOf(albumArtist(track));
  // The same album from MusicBrainz, which knows it by its release group, and from somewhere else.
  /** @type {Map<string, string>} */
  const releases = new Map();
  for (const { track } of music) if (track.album && track.releaseGroupId) releases.set(albumKey(track), track.releaseGroupId);
  /** @type {ListeningRanks} */
  const albums = new Map();
  /** @type {Map<string, FolioTrack>} */
  const songs = new Map();
  /** @type {ListeningRanks} */
  const genres = new Map();
  /** @param {ListeningRanks} map @param {string} key @param {string} name @param {string} detail @param {ListeningDay} entry */
  function add(map, key, name, detail, entry) {
    const previous = map.get(key);
    map.set(key, { key, name, detail, seconds: (previous?.seconds ?? 0) + entry.seconds, plays: (previous?.plays ?? 0) + entry.plays });
  }
  /** @param {ListeningRanks} map */
  const rank = map => [...map.values()].sort((a, b) => b.seconds - a.seconds || b.plays - a.plays || a.name.localeCompare(b.name));
  for (const entry of music) {
    const { track } = entry;
    if (track.album) {
      const key = track.releaseGroupId || releases.get(albumKey(track)) || albumKey(track);
      add(albums, key, track.album, albumArtist(track), entry);
      if (!songs.has(key) || (!songs.get(key)?.albumId && track.albumId)) songs.set(key, track);
    }
    for (const genre of new Set(track.genres?.length ? track.genres : [track.genre])) {
      if (genre && genre !== 'Archivo local') add(genres, keyOf(genre), genre, '', entry);
    }
  }
  return { albums: rank(albums).map(album => ({ ...album, track: /** @type {FolioTrack} */ (songs.get(album.key)) })), genres: rank(genres) };
}
