import { recordingIndex, uniqueRecordings } from '../playback/recordingIdentity.js';
import { searchKey } from '../catalog/localSearch.js';

/** @typedef {import('./listeningLibrary.js').FolioTrack} FolioTrack */
/** @typedef {import('./listeningLibrary.js').Library} Library */
/** @typedef {import('./listeningLibrary.js').HistoryEntry} HistoryEntry */

const day = 24 * 60 * 60 * 1000;
/** @param {unknown} value */
const keyOf = value => typeof value === 'string' ? searchKey(value) : '';
/** @param {FolioTrack} track */
const artistKey = track => track.creatorId || keyOf(track.artist);
/** @param {unknown} value */
const numeric = value => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;

/** @param {FolioTrack} track */
function eligible(track) {
  if (!track || typeof track.id !== 'string' || !track.id || !keyOf(track.title) || !keyOf(track.artist)) return false;
  const provider = track.providerId || track.provider || (track.id.startsWith('audius:') ? 'audius' : '');
  if (!provider || ['local', 'bundle', 'bundled'].includes(provider) || track.isPlayable === false) return false;
  // Only use a provider's presently playable catalog in mixes, never a stale history snapshot or a demo.
  const sourceUri = typeof track.source === 'object' ? track.source?.uri : undefined;
  return track.availability === 'public' || track.availability === 'available'
    || (track.availability == null && provider === 'audius' && /^https:\/\/api\.audius\.co\/v1\/tracks\/[A-Za-z0-9]+\/stream(?:\?|$)/.test(sourceUri ?? ''));
}

/** @param {Map<string, number>} weights @param {string} key @param {number} delta */
function addWeight(weights, key, delta) {
  if (key) weights.set(key, (weights.get(key) ?? 0) + delta);
}

/** How much a song of the history is liked, by what was heard of it and how long ago. */
/** @param {HistoryEntry} entry @param {number} now */
export function listeningWeight(entry, now) {
  const days = numeric(now - (entry.lastActivityAt || entry.lastPlayedAt)) / day;
  return (Math.log1p(entry.seconds / 30) + Math.log1p(entry.plays)
    + Math.min(4, entry.completed) * 1.6 - Math.min(6, entry.skipped) * 1.1) / (1 + days / 45);
}

/** Stations carry a country where songs carry an artist, so they never seed recommendations. */
/** @param {HistoryEntry} entry */
const meaningful = entry => !entry.track.id.startsWith('radio:') && entry.lastEventType !== 'skip'
  && (entry.seconds >= 15 || entry.completed > 0);
const unnamedArtists = new Set(['artista desconocido', 'unknown artist', 'tu musica', 'varios artistas', 'various artists']);
/** @param {unknown} value */
function genreKey(value) {
  const key = keyOf(value);
  if (['archivo local', 'unknown', 'otro', 'other'].includes(key)) return '';
  return key === 'classical' ? 'clasica' : key;
}
/** @param {FolioTrack} track */
const creditedArtist = track => {
  const name = keyOf(track.artist);
  return unnamedArtists.has(name) ? '' : name;
};

/** @param {Pick<Library, 'history' | 'preferences'>} library @param {number} [now] */
export function listeningSeeds(library, now = Date.now()) {
  const artists = new Map();
  const genres = new Map();
  if (library.preferences.historyEnabled) {
    for (const entry of library.history.filter(meaningful)) {
      const weight = listeningWeight(entry, now);
      if (weight <= 0) continue;
      const track = entry.track;
      const key = creditedArtist(track);
      const artist = artists.get(key);
      if (key) artists.set(key, { weight: (artist?.weight ?? 0) + weight,
        name: artist?.name ?? track.artist, creatorId: artist?.creatorId ?? track.creatorId,
        providerId: (artist?.creatorId ? artist.providerId : track.providerId) ?? '' });
      const genre = genreKey(track.genre);
      if (genre) genres.set(genre, (genres.get(genre) ?? 0) + weight);
    }
  }
  return {
    artists: [...artists.values()].sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name, 'es'))
      .slice(0, 2).map(({ name, creatorId, providerId }) => ({ name, creatorId, providerId })),
    genre: [...genres].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0]?.[0] ?? '',
  };
}

/** Rank a small set of MusicBrainz discovery seeds using durable library signals.
 * @param {Library} library @param {FolioTrack[]} favorites @param {number} [now] */
export function discoverySeeds(library, favorites, now = Date.now()) {
  /** @type {Map<string, {name:string, artistId?:string, weight:number, favoriteSong:boolean}>} */
  const artists = new Map();
  /** @type {Map<string, number>} */
  const genres = new Map();
  /** @param {string | undefined} name @param {string | undefined} id @param {number} weight @param {boolean} [favoriteSong] */
  function artist(name, id, weight, favoriteSong = false) {
    const key = keyOf(name);
    if (!name || !key || unnamedArtists.has(key) || weight <= 0) return;
    // Keep homonymous artists with distinct MusicBrainz identities separate.
    const identity = id || key;
    const previous = artists.get(identity);
    artists.set(identity, { name, artistId: id, weight: (previous?.weight ?? 0) + weight, favoriteSong: favoriteSong || !!previous?.favoriteSong });
  }
  /** @param {FolioTrack} track @param {number} weight @param {boolean} [favorite] */
  function learn(track, weight, favorite = false) {
    if (weight <= 0 || track.id.startsWith('radio:')) return;
    artist(track.primaryArtist || track.artist, track.artistId, weight, favorite);
    for (const genre of new Set(track.genres?.length ? track.genres : [track.genre])) addWeight(genres, genreKey(genre), weight);
  }
  if (library.preferences.historyEnabled) {
    for (const entry of library.history.filter(meaningful)) learn(entry.track, listeningWeight(entry, now));
  }
  for (const track of favorites) learn(track, 5, true);
  for (const album of library.savedAlbums) artist(album.artist, album.artistId, 5);
  for (const followed of library.followedArtists) artist(followed.name, followed.mbid, 4);
  const ranked = [...artists.values()].sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
  const favorite = ranked.find(seed => seed.favoriteSong);
  const selected = ranked.slice(0, 2);
  if (favorite && !selected.includes(favorite)) selected[1] = favorite;
  return {
    artists: selected.map(({ name, artistId, favoriteSong }) => ({ name, artistId, favoriteSong })),
    genre: [...genres].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
  };
}

/** @param {FolioTrack[]} tracks @param {FolioTrack[]} favorites */
export function relatedToFavorites(tracks, favorites) {
  if (!favorites.length) return [];
  const heard = recordingIndex(favorites);
  const names = new Set(favorites.map(creditedArtist).filter(Boolean));
  const genres = new Set(favorites.flatMap(track => track.genres?.length ? track.genres : [track.genre]).map(genreKey).filter(Boolean));
  const albums = new Set(favorites.map(track => track.releaseGroupId).filter(Boolean));
  const matches = uniqueRecordings(tracks).filter(track => !heard.find(track) && !track.id.startsWith('radio:') && track.isPlayable !== false);
  return matches.map(track => ({
    track,
    weight: (track.releaseGroupId && albums.has(track.releaseGroupId) ? 4 : 0)
      + (names.has(creditedArtist(track)) ? 3 : 0)
      + ((track.genres?.length ? track.genres : [track.genre]).some(genre => genres.has(genreKey(genre))) ? 1 : 0),
  })).filter(item => item.weight > 0).sort((a, b) => b.weight - a.weight || a.track.id.localeCompare(b.track.id)).map(item => item.track);
}

/** @param {Library} library @param {FolioTrack[]} tracks @param {HistoryEntry[]} history @param {number} now */
function preferences(library, tracks, history, now) {
  /** @type {Map<string, number>} */
  const artists = new Map();
  /** @type {Map<string, number>} */
  const genres = new Map();
  /** @type {Map<string, number>} */
  const names = new Map();
  /** @type {Map<string, number>} */
  const heardArtists = new Map();
  /** @type {Map<string, number>} */
  const heardGenres = new Map();
  /** @type {Map<string, string>} */
  const genreLabels = new Map();
  const knownTracks = new Map([...library.onlineTracks, ...tracks].map(track => [track.id, track]));

  /** @param {FolioTrack} track @param {number} weight */
  function learn(track, weight) {
    const genre = genreKey(track.genre);
    if (genre && track.genre && !genreLabels.has(genre)) genreLabels.set(genre, track.genre.trim());
    addWeight(genres, genre, weight);
    addWeight(artists, track.creatorId ?? '', weight);
    addWeight(names, creditedArtist(track), weight);
  }

  for (const entry of history) {
    if (entry.track.id.startsWith('radio:')) continue;
    const weight = listeningWeight(entry, now);
    if (meaningful(entry) || entry.skipped) learn(entry.track, weight);
    if (meaningful(entry)) {
      addWeight(heardArtists, creditedArtist(entry.track), weight);
      addWeight(heardGenres, genreKey(entry.track.genre), weight);
    }
  }
  for (const id of library.saved) {
    const track = knownTracks.get(id);
    if (track) learn(track, 4);
  }
  for (const artist of library.followedArtists) addWeight(artists, artist.id, 6);

  return { artists, names, genres, genreLabels, heardArtists, heardGenres };
}

/** @param {string} id @param {number} seed */
function variation(id, seed) {
  const text = `${id}:${seed}`;
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

/** @param {number} now */
function calendarSeeds(now) {
  const date = new Date(now);
  const localDay = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / day);
  return { daily: localDay, weekly: Math.floor((localDay + 3) / 7) };
}

/** @template {FolioTrack} T @param {T[]} tracks @param {(track: T) => number} score */
function ranked(tracks, score) {
  return tracks.map(track => ({ track, score: score(track) }))
    .sort((left, right) => right.score - left.score || left.track.id.localeCompare(right.track.id))
    .map(entry => entry.track);
}

/** @template {FolioTrack} T @param {T[]} tracks @param {number} limit */
function variedArtists(tracks, limit) {
  const result = [];
  const remaining = [];
  const counts = new Map();
  for (const track of tracks) {
    const key = artistKey(track);
    const count = counts.get(key) ?? 0;
    if (count >= 2 || (result.length > 0 && artistKey(result[result.length - 1]) === key)) {
      remaining.push(track);
      continue;
    }
    result.push(track);
    counts.set(key, count + 1);
    if (result.length === limit) return result;
  }
  return result.concat(remaining.slice(0, limit - result.length));
}

/** @template {FolioTrack} T @param {Library} library @param {T[]} candidates @param {{now?: number, limit?: number}} [options] */
export function buildRecommendations(library, candidates, options = {}) {
  const now = typeof options.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const limit = typeof options.limit === 'number' && Number.isInteger(options.limit) ? Math.max(1, Math.min(30, options.limit)) : 12;
  const seeds = calendarSeeds(now);
  // Recordings the listener hid are never recommended again.
  const hidden = new Set(library.hidden ?? []);
  const byId = new Map(candidates.filter(track => eligible(track) && !hidden.has(track.id)).map(track => [track.id, track]));
  const tracks = uniqueRecordings([...byId.values()]);
  const catalog = recordingIndex(tracks);
  const history = library.preferences.historyEnabled ? library.history : [];
  const recentById = new Map(history.map(entry => [entry.track.id, entry]));
  const historyIndex = recordingIndex(history.map(entry => entry.track));
  /** @param {FolioTrack} track */
  const recent = track => recentById.get(track.id) ?? recentById.get(historyIndex.find(track)?.id ?? '');
  const followed = new Set(library.followedArtists.map(artist => artist.id));
  const saved = new Set(library.saved);
  const savedIndex = recordingIndex([...library.onlineTracks, ...byId.values()].filter(track => saved.has(track.id)));
  const familiarArtists = new Set(history.filter(entry => entry.lastPlayedAt > 0).map(entry => artistKey(entry.track)));
  const { artists, names, genres, genreLabels, heardArtists, heardGenres } = preferences(library, tracks, history, now);
  const suitable = tracks.filter(track => {
    const previous = recent(track);
    return previous?.lastEventType !== 'skip' || now - (previous.lastActivityAt ?? previous.lastPlayedAt) >= day * 14;
  });
  /** @param {FolioTrack} track */
  const affinity = track => (track.creatorId && artists.has(track.creatorId) ? artists.get(track.creatorId) ?? 0
    : names.get(creditedArtist(track)) ?? 0) + (genres.get(genreKey(track.genre)) ?? 0) * .65;
  /** @param {FolioTrack} track */
  const listeningAffinity = track => (heardArtists.get(creditedArtist(track)) ?? 0) + (heardGenres.get(genreKey(track.genre)) ?? 0) * .65;
  /** @param {FolioTrack} track */
  const popularity = track => Math.log1p(numeric(track.playCount) + 2 * numeric(track.favoriteCount)) * .14;
  const discovery = suitable.filter(track => !recent(track)?.lastPlayedAt && !savedIndex.find(track));
  const forYou = variedArtists(ranked(discovery.filter(track => listeningAffinity(track) > 0),
    track => listeningAffinity(track) + popularity(track)), limit);

  const daily = variedArtists(ranked(suitable, track => {
    const lastPlayedAt = recent(track)?.lastPlayedAt;
    const recentPenalty = lastPlayedAt && now - lastPlayedAt < day ? 8 : 0;
    return affinity(track) + popularity(track) + variation(track.id, seeds.daily) * 3 - recentPenalty;
  }), limit);
  const weeklyRanking = ranked(discovery, track => {
    const key = artistKey(track);
    const novelty = followed.has(key) || familiarArtists.has(key) ? 0 : 4;
    return affinity(track) * .55 + popularity(track) + novelty + variation(track.id, seeds.weekly) * 4;
  });
  const weekly = variedArtists(weeklyRanking, limit);
  const similar = variedArtists(ranked(discovery.filter(track => affinity(track) > 0),
    track => affinity(track) + popularity(track)), limit);
  const favorites = uniqueRecordings(library.saved.map(id => byId.get(id)).filter(track => track !== undefined)).slice(0, limit);
  const replay = uniqueRecordings(history.filter(entry => (entry.seconds > 0 || entry.completed > 0)
    && entry.lastEventType !== 'skip')
    .sort((a, b) => b.completed - a.completed || b.seconds - a.seconds || b.lastPlayedAt - a.lastPlayedAt)
    .map(entry => catalog.find(entry.track)).filter(track => track !== undefined)).slice(0, limit);

  const discoverArtists = new Map();
  for (const track of weeklyRanking) {
    const id = track.creatorId;
    if (!id || followed.has(id) || familiarArtists.has(id) || discoverArtists.has(id)) continue;
    discoverArtists.set(id, {
      id, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified,
      artworkUrl: track.creatorArtworkUrl, artworkUrls: track.creatorArtworkUrls,
    });
    if (discoverArtists.size === limit) break;
  }

  const preferredGenres = [...genres.entries()].filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 6).map(([key]) => genreLabels.get(key));
  return { daily, weekly, favorites, replay, similar, forYou, discoverArtists: [...discoverArtists.values()], preferredGenres };
}

