import { askSource } from '../../services/sourceHealth.js';
import { after } from '../../services/steadyTimer.js';
import { hasAlternateVersionLabel } from '../recordingVersions.js';
import { ownerName, plainAbout, plainTitle } from '../unbranded.js';

const api = 'https://api.audius.co/v1';
const appName = 'FolioFM';
const trackIdPattern = /^[a-z0-9]{1,64}$/i;
const trackIdPrefix = 'audius:';
const imageUrlPattern = /^https:\/\/[a-z0-9.-]+(?::\d+)?(\/[^\s\\]+)$/i;
const mirrorUrlPattern = /^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i;
const maxFeedOffset = 200;
const metadataTtl = 60_000;
const maxMetadataEntries = 120;
const requestTimeout = 12_000;
const metadata = new Map();
const pendingRequests = new Map();
const preparedTrackTtl = 12_000;
let preparedTrack;
let retryAfter = 0;

// Audius delivers its highest public streaming quality through the track stream endpoint.
export const audiusStreamFormat = Object.freeze({ codec: 'MP3', maxBitrateKbps: 320, sampleRateHz: 48000 });
export const audiusGenres = Object.freeze([
  'Electronic', 'Hip-Hop/Rap', 'Pop', 'House', 'R&B/Soul', 'Rock', 'Latin',
  'Alternative', 'Ambient', 'Jazz', 'Indie', 'Bass', 'Techno', 'Drum & Bass', 'Afrobeats',
]);

function rawAudiusId(id) {
  if (typeof id !== 'string') return null;
  const rawId = id.startsWith(trackIdPrefix) ? id.slice(trackIdPrefix.length) : id;
  return trackIdPattern.test(rawId) ? rawId : null;
}

function streamSource(id) {
  return { uri: `${api}/tracks/${id}/stream?app_name=${appName}` };
}

function playbackSource(id, entry) {
  const canonical = streamSource(id);
  const { track_cid: cid, preview_cid: preview, stream } = entry;
  if (typeof cid !== 'string' || !cid || cid === preview || typeof stream?.url !== 'string') return canonical;
  try {
    const url = new URL(stream.url);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.hash
        && url.pathname === `/tracks/cidstream/${cid}` && url.searchParams.get('signature')) {
      return { uri: stream.url, fallbackUri: canonical.uri };
    }
  } catch {
    // Older providers may only expose the canonical stream route.
  }
  return canonical;
}

function optionalText(value) {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function normalizeIsrc(value) {
  const code = optionalText(value)?.replace(/-/g, '').toUpperCase();
  return code && /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(code) ? code : undefined;
}

function coverUrls(artwork, sizes) {
  const variants = sizes
    .map(size => artwork?.[size])
    .filter(url => typeof url === 'string' && imageUrlPattern.test(url));
  if (!variants.length) return [];

  const mirrors = Array.isArray(artwork.mirrors) ? artwork.mirrors : [];
  const hosts = mirrors
    .filter(mirror => typeof mirror === 'string' && mirrorUrlPattern.test(mirror))
    .map(mirror => mirror.replace(/\/$/, ''));
  return [...new Set(variants.flatMap(uri => {
    const [, path] = uri.match(imageUrlPattern);
    return [uri, ...hosts.map(host => host + path)];
  }))];
}

function normalizeDate(value) {
  return typeof value === 'string' ? value.replace(/(\.\d{3})\d+/, '$1') : undefined;
}

function formatCopyright(value) {
  const notice = optionalText(value?.text) ?? optionalText(value);
  if (!notice) return undefined;
  const year = optionalText(value?.year);
  return year ? `${year} ${notice}` : notice;
}

function audiusTrack(entry) {
  if (!entry || entry.is_streamable === false || (entry.is_streamable !== true && entry.access?.stream !== true)) return null;
  if (entry.is_stream_gated || entry.stream_conditions || entry.is_unlisted) return null;
  if (entry.is_private || entry.is_delete || entry.is_available === false || entry.user?.is_deactivated || entry.access?.stream === false) return null;
  // Unkeyed public playback cannot resolve tracks restricted to selected API keys.
  if (entry.allowed_api_keys != null) return null;

  const { id, title, user, genre, permalink, artwork, duration } = entry;
  if (typeof id !== 'string' || !trackIdPattern.test(id)) return null;
  if (typeof title !== 'string' || !title.trim() || typeof user?.name !== 'string' || !user.name.trim()) return null;
  if (typeof permalink !== 'string' || !/^\/[^/\\\s?#]+\/[^/\\\s?#]+$/.test(permalink)) return null;
  const originalFilename = optionalText(entry.orig_filename)?.replace(/\.[a-z0-9]+$/i, '').replaceAll('_', ' ');
  if (entry.remix_of?.tracks?.length || entry.stem_of?.parent_track_id || entry.is_remix === true
      || entry.is_preview_only === true || entry.is_preview === true
      || hasAlternateVersionLabel(title) || hasAlternateVersionLabel(originalFilename)) return null;

  const artworkUrls = coverUrls(artwork, ['480x480', '1000x1000', '150x150']);
  const artworkLargeUrls = coverUrls(artwork, ['1000x1000', '480x480', '150x150']);
  const thumbnailUrls = coverUrls(artwork, ['150x150', '480x480', '1000x1000']);
  const creatorArtworkUrls = coverUrls(user.profile_picture, ['150x150', '480x480', '1000x1000']);
  const dates = [entry.release_date, entry.created_at, entry.create_date].map(normalizeDate);
  if (entry.is_scheduled_release && !(Date.parse(dates[0]) <= Date.now())) return null;
  const releaseDate = dates.find(date => Number.isFinite(Date.parse(date)));
  const collaborators = Array.isArray(entry.collaborators) ? entry.collaborators : [];
  const contributors = [...new Set(collaborators.map(artist => optionalText(artist?.name)).filter(Boolean))];
  const releaseYear = dates[0] && Number.isFinite(Date.parse(dates[0])) ? new Date(dates[0]).getUTCFullYear() : undefined;

  return {
    id: `${trackIdPrefix}${id}`,
    title: title.trim(),
    providerId: 'audius',
    externalId: id,
    availability: 'public',
    artist: user.name.trim(),
    contributors,
    album: optionalText(entry.album_backlink?.playlist_name),
    creatorId: typeof user.id === 'string' && trackIdPattern.test(user.id) ? user.id : undefined,
    creatorHandle: typeof user.handle === 'string' ? user.handle.trim() : undefined,
    creatorVerified: user.is_verified === true,
    creatorArtworkUrl: creatorArtworkUrls[0],
    creatorArtworkUrls,
    genre: typeof genre === 'string' && genre.trim() ? genre.trim() : 'Music',
    color: '#A4BCB1',
    ink: '#203E39',
    artworkUrl: artworkUrls[0],
    artworkUrls,
    artworkLargeUrls,
    thumbnailUrl: thumbnailUrls[0],
    thumbnailUrls,
    releaseDate,
    releaseYear,
    isrc: normalizeIsrc(entry.isrc),
    playCount: Number.isFinite(entry.play_count) ? entry.play_count : undefined,
    favoriteCount: Number.isFinite(entry.favorite_count) ? entry.favorite_count : undefined,
    description: optionalText(entry.description),
    license: optionalText(entry.license),
    copyright: formatCopyright(entry.copyright_line),
    recordingCopyright: formatCopyright(entry.producer_copyright_line),
    duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
    source: streamSource(id),
    audiusUrl: `https://audius.co${permalink}`,
  };
}

function audiusCreator(entry, requireTracks = true) {
  if (!entry || entry.is_deactivated || entry.is_available === false || (requireTracks && !(entry.track_count > 0))) return null;

  const { id, name, handle, profile_picture: profilePicture } = entry;
  if (typeof id !== 'string' || !trackIdPattern.test(id)) return null;
  if (typeof name !== 'string' || !name.trim() || typeof handle !== 'string' || !handle.trim()) return null;

  const artworkUrls = coverUrls(profilePicture, ['480x480', '150x150', '1000x1000']);
  const cover = coverUrls(entry.cover_photo, ['2000x', '640x']);
  return {
    id,
    name: name.trim(),
    handle: handle.trim(),
    verified: entry.is_verified === true,
    artworkUrl: artworkUrls[0],
    artworkUrls,
    coverUrl: cover[0],
    coverUrls: cover,
    bio: optionalText(entry.bio),
    followerCount: entry.follower_count,
    trackCount: entry.track_count,
    audiusUrl: 'https://audius.co/' + encodeURIComponent(handle.trim()),
  };
}

function audiusCollection(entry) {
  if (!entry || entry.is_private || entry.is_delete || entry.is_unlisted || entry.is_available === false) return null;
  if (entry.is_stream_gated || entry.stream_conditions || entry.track_count === 0 || entry.user?.is_deactivated) return null;
  const releaseDate = normalizeDate(entry.release_date);
  if (entry.is_scheduled_release && !(Date.parse(releaseDate) <= Date.now())) return null;

  const { id, playlist_name: title, user, artwork, permalink, track_count: trackCount, description } = entry;
  if (typeof id !== 'string' || !trackIdPattern.test(id)) return null;
  if (typeof title !== 'string' || !title.trim() || typeof user?.name !== 'string' || !user.name.trim()) return null;

  const kind = entry.is_album ? 'album' : 'playlist';
  const artworkUrls = coverUrls(artwork, ['480x480', '1000x1000', '150x150']);
  const thumbnailUrls = coverUrls(artwork, ['150x150', '480x480', '1000x1000']);
  const audiusUrl = typeof permalink === 'string' && /^\/[^/\\\s?#]+\/(?:album|playlist)\/[^/\\\s?#]+$/.test(permalink)
    ? `https://audius.co${permalink}` : undefined;

  return {
    id,
    kind,
    title: entry.is_album ? title.trim() : plainTitle(title.trim()),
    artist: entry.is_album ? user.name.trim() : ownerName(user.name.trim()),
    description: typeof description === 'string' ? plainAbout(description.trim()) : '',
    trackCount: Number.isInteger(trackCount) && trackCount > 0 ? trackCount : undefined,
    releaseDate: Number.isFinite(Date.parse(releaseDate)) ? releaseDate : undefined,
    color: '#B6A0B8',
    ink: '#38293E',
    artworkUrl: artworkUrls[0],
    artworkUrls,
    thumbnailUrl: thumbnailUrls[0],
    thumbnailUrls,
    audiusUrl,
    artworkLargeUrls: coverUrls(artwork, ['1000x1000', '480x480', '150x150']),
  };
}

function requestError(status) {
  return Object.assign(new Error(`El catálogo no pudo responder (${status}).`), { status });
}

function abortError() {
  return Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });
}

function consumeRequest(entry, signal) {
  entry.consumers++;
  return new Promise((resolve, reject) => {
    function complete(callback, value) {
      signal?.removeEventListener('abort', onAbort);
      entry.consumers--;
      callback(value);
    }

    function onAbort() {
      complete(reject, abortError());
      if (entry.consumers === 0) entry.controller.abort();
    }

    signal?.addEventListener('abort', onAbort, { once: true });
    const finish = (callback, value) => {
      if (!signal?.aborted) complete(callback, value);
    };
    entry.promise.then(value => finish(resolve, value), error => finish(reject, error));
  });
}

async function fetchData(path, params, signal, cache = true) {
  if (signal?.aborted) throw abortError();
  const query = params ? `${params}&app_name=${appName}` : `app_name=${appName}`;
  const url = `${api}/${path}?${query}`;
  const cached = cache ? metadata.get(url) : undefined;
  if (cached?.expiresAt > Date.now()) return cached.data;
  if (retryAfter > Date.now()) throw requestError(429);

  const key = cache ? url : `fresh:${url}`;
  const pending = pendingRequests.get(key);
  if (pending && !pending.controller.signal.aborted) return consumeRequest(pending, signal);

  const entry = { controller: new AbortController(), consumers: 0 };
  let late = false;
  const stopWaiting = after(requestTimeout, () => { late = true; entry.controller.abort(); });
  entry.promise = askSource('audius', () => fetch(url, { signal: entry.controller.signal, cache: 'no-store' }).then(async response => {
    if (response.status === 429) {
      const header = response.headers.get('Retry-After');
      const delay = header ? Number(header) * 1000 || Date.parse(header) - Date.now() : 5000;
      retryAfter = Date.now() + Math.max(delay || 5000, 1000);
    }
    if (!response.ok) throw requestError(response.status);
    const { data } = await response.json();
    if (cache && !entry.controller.signal.aborted) {
      if (!metadata.has(url) && metadata.size >= maxMetadataEntries) {
        metadata.delete(metadata.keys().next().value);
      }
      metadata.set(url, { data, expiresAt: Date.now() + metadataTtl });
    }
    return data;
  }), () => !late && entry.controller.signal.aborted).finally(() => {
    stopWaiting();
    if (pendingRequests.get(key) === entry) pendingRequests.delete(key);
  });
  pendingRequests.set(key, entry);
  return consumeRequest(entry, signal);
}

async function fetchEntries(path, params, signal) {
  const data = await fetchData(path, params, signal);
  if (!Array.isArray(data)) throw new Error('El catálogo ha devuelto una respuesta incompleta.');
  return data;
}

function normalizeTracks(data) {
  const tracks = new Map();
  for (const entry of data) {
    const track = audiusTrack(entry);
    if (track) tracks.set(track.id, track);
  }
  return [...tracks.values()];
}

async function fetchTrackPage(path, filters, limit, offset, signal, maxOffset = Infinity) {
  const params = `limit=${limit}&offset=${offset}${filters}`;
  const data = await fetchEntries(path, params, signal);
  const nextOffset = offset + limit;
  return {
    tracks: normalizeTracks(data),
    nextOffset: data.length >= limit && nextOffset <= maxOffset ? nextOffset : null,
  };
}

/** The smallest question there is, always to Audius itself and never to what is kept of it. @param {AbortSignal} [signal] */
export const askAudius = signal => fetchData('tracks/trending', 'limit=1&offset=0', signal, false);

export async function fetchAudiusTracks(query, signal, offset = 0) {
  const term = typeof query === 'string' ? query.trim() : '';
  return term
    ? fetchTrackPage('tracks/search', `&query=${encodeURIComponent(term)}`, 20, offset, signal)
    : fetchTrackPage('tracks/trending', '&genre=Ambient', 12, offset, signal, maxFeedOffset);
}

export function fetchAudiusNewReleases(signal, offset = 0) {
  return fetchTrackPage('tracks/latest', '', 12, offset, signal, maxFeedOffset);
}

export function fetchAudiusTrending({ genre, offset = 0 } = {}, signal) {
  const filter = typeof genre === 'string' && genre.trim() ? `&genre=${encodeURIComponent(genre.trim())}` : '';
  return fetchTrackPage('tracks/trending', filter, 12, offset, signal, maxFeedOffset);
}

function changedAvailability(error) {
  // Detail lookups can return 400 when an opaque ID no longer decodes.
  return [400, 401, 403, 404, 410, 451].includes(error?.status);
}

async function fetchTrackEntry(id, signal, cache) {
  try {
    const entry = await fetchData(`tracks/${id}`, '', signal, cache);
    return entry?.id === id ? entry : null;
  } catch (error) {
    if (changedAvailability(error)) return null;
    throw error;
  }
}

export async function fetchAudiusTrack(trackId, signal) {
  const id = rawAudiusId(trackId);
  return id ? audiusTrack(await fetchTrackEntry(id, signal, true)) : null;
}

export async function prepareAudiusPlayback(trackId, signal) {
  const id = rawAudiusId(trackId);
  if (!id) return;
  const entry = await fetchTrackEntry(id, signal, false);
  if (audiusTrack(entry) && !signal?.aborted) {
    preparedTrack = { id, entry, expiresAt: Date.now() + preparedTrackTtl };
  }
}

export async function resolveAudiusStream(trackId, signal) {
  const id = rawAudiusId(trackId);
  if (!id) return null;
  const warmed = preparedTrack?.id === id && preparedTrack.expiresAt > Date.now() ? preparedTrack.entry : null;
  preparedTrack = undefined;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  // Keep the access check live even when the upcoming track's metadata is ready.
  const detail = warmed ?? fetchTrackEntry(id, controller.signal, false);
  const access = fetchData(`tracks/${id}/access-info`, '', controller.signal, false)
    .then(info => ({ info }), error => ({ error }));
  try {
    const entry = await detail;
    if (!audiusTrack(entry)) return null;
    const { info, error } = await access;
    if (error) throw error;
    return info?.access?.stream === true && info.is_stream_gated === false && !info.stream_conditions
      ? playbackSource(id, entry) : null;
  } catch (error) {
    if (changedAvailability(error)) return null;
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
    controller.abort();
  }
}

function normalizeCreators(data, excludedId) {
  const creators = new Map();
  for (const entry of data) {
    const creator = audiusCreator(entry);
    if (creator && creator.id !== excludedId) creators.set(creator.id, creator);
  }
  return [...creators.values()];
}

export async function fetchAudiusCreators(query, signal, offset = 0) {
  const term = typeof query === 'string' ? query.trim() : '';
  if (!term) return { creators: [], nextOffset: null };

  const limit = 20;
  const params = `query=${encodeURIComponent(term)}&limit=${limit}&offset=${offset}`;
  const data = await fetchEntries('users/search', params, signal);
  return { creators: normalizeCreators(data), nextOffset: data.length >= limit ? offset + limit : null };
}

export async function fetchAudiusArtist(artistId, signal) {
  const id = rawAudiusId(artistId);
  if (!id) return null;
  try {
    const entry = await fetchData(`users/${id}`, '', signal);
    return entry?.id === id ? audiusCreator(entry, false) : null;
  } catch (error) {
    if (changedAvailability(error)) return null;
    throw error;
  }
}

export async function fetchAudiusRelatedArtists(artistId, signal, offset = 0) {
  const id = rawAudiusId(artistId);
  if (!id) return { creators: [], nextOffset: null };
  const limit = 12;
  const data = await fetchEntries(`users/${id}/related`, `limit=${limit}&offset=${offset}`, signal);
  return { creators: normalizeCreators(data, id), nextOffset: data.length >= limit ? offset + limit : null };
}

export async function fetchAudiusCreatorTracks(creatorId, signal, offset = 0) {
  if (typeof creatorId !== 'string' || !trackIdPattern.test(creatorId)) return { tracks: [], nextOffset: null };

  const filters = '&filter_tracks=public&gate_condition=ungated&sort_method=release_date&sort_direction=desc';
  return fetchTrackPage(`users/${creatorId}/tracks`, filters, 20, offset, signal);
}

export function fetchAudiusArtistTopTracks(artistId, signal, offset = 0) {
  const id = rawAudiusId(artistId);
  if (!id) return Promise.resolve({ tracks: [], nextOffset: null });
  const filters = '&filter_tracks=public&gate_condition=ungated&sort_method=plays&sort_direction=desc';
  return fetchTrackPage(`users/${id}/tracks`, filters, 12, offset, signal);
}

function normalizeCollections(data, kind) {
  const collections = new Map();
  for (const entry of data) {
    const collection = audiusCollection(entry);
    if (collection?.kind === kind) collections.set(collection.id, collection);
  }
  return [...collections.values()];
}

export async function fetchAudiusArtistAlbums(artistId, signal, offset = 0) {
  const id = rawAudiusId(artistId);
  if (!id) return { collections: [], nextOffset: null };
  const limit = 12;
  const data = await fetchEntries(`users/${id}/albums`, `limit=${limit}&offset=${offset}`, signal);
  return { collections: normalizeCollections(data, 'album'), nextOffset: data.length >= limit ? offset + limit : null };
}

export async function fetchAudiusCollections(query, mode, signal, offset = 0) {
  if (mode !== 'albums' && mode !== 'playlists') return { collections: [], nextOffset: null };

  const albumMode = mode === 'albums';
  const term = typeof query === 'string' ? query.trim() : '';
  const limit = 16;
  const params = `limit=${limit}&offset=${offset}`;
  let data;

  if (term && albumMode) {
    // Audius returns album matches through full search. Playlist search omits albums.
    const result = await fetchData('search/full', `${params}&query=${encodeURIComponent(term)}`, signal);
    data = result?.albums;
    if (!Array.isArray(data)) throw new Error('El catálogo ha devuelto una respuesta incompleta.');
  } else if (term) {
    data = await fetchEntries('playlists/search', `${params}&query=${encodeURIComponent(term)}`, signal);
  } else {
    const path = albumMode ? 'playlists/new-releases' : 'playlists/trending';
    data = await fetchEntries(path, `${params}&type=${albumMode ? 'album' : 'playlist'}`, signal);
  }

  const kind = albumMode ? 'album' : 'playlist';
  return { collections: normalizeCollections(data, kind), nextOffset: data.length >= limit ? offset + limit : null };
}

async function collectionDetail(id, signal) {
  try {
    const data = await fetchData(`playlists/${id}`, '', signal);
    const entry = Array.isArray(data) ? data.find(item => item?.id === id) : data;
    return entry?.id === id ? entry : null;
  } catch (error) {
    if (changedAvailability(error)) return null;
    throw error;
  }
}

export async function fetchAudiusCollection(collectionId, signal) {
  if (typeof collectionId !== 'string' || !trackIdPattern.test(collectionId)) return null;
  return audiusCollection(await collectionDetail(collectionId, signal));
}

export async function fetchAudiusCollectionTracks(collectionId, signal, offset = 0) {
  if (offset !== 0 || typeof collectionId !== 'string' || !trackIdPattern.test(collectionId)) {
    return { tracks: [], nextOffset: null };
  }
  const entry = await collectionDetail(collectionId, signal);
  if (!audiusCollection(entry)) return { tracks: [], nextOffset: null };

  // The playlist tracks endpoint returns a full array without server-side pagination.
  const expectedCount = entry.track_count ?? entry.playlist_contents?.length;
  const hasCompleteTracks = Array.isArray(entry.tracks) && entry.tracks.length === expectedCount
    && entry.tracks.every(track => typeof track?.is_streamable === 'boolean' || typeof track?.access?.stream === 'boolean');
  const tracks = hasCompleteTracks ? entry.tracks : await fetchEntries(`playlists/${collectionId}/tracks`, '', signal);
  const album = entry.is_album ? audiusCollection(entry) : null;
  const normalized = normalizeTracks(tracks).map(track => track.artworkUrl || !album?.artworkUrl ? track : {
    ...track, artworkUrl: album.artworkUrl, artworkUrls: album.artworkUrls,
    thumbnailUrl: album.thumbnailUrl, thumbnailUrls: album.thumbnailUrls, artworkLargeUrls: album.artworkLargeUrls,
  });
  return { tracks: normalized, nextOffset: null };
}

export async function fetchAudiusTrackDetails(ids, signal) {
  const trackIds = new Set();
  for (const id of ids) {
    if (typeof id !== 'string' || !id.startsWith(trackIdPrefix)) continue;
    const rawId = id.slice(trackIdPrefix.length);
    if (trackIdPattern.test(rawId)) trackIds.add(rawId);
  }

  const uniqueIds = [...trackIds];
  const batchSize = 20;
  const entries = [];
  for (let offset = 0; offset < uniqueIds.length; offset += batchSize) {
    const params = uniqueIds.slice(offset, offset + batchSize).map(id => `id=${id}`).join('&');
    entries.push(...await fetchEntries('tracks', params, signal));
  }
  return normalizeTracks(entries);
}
