import * as FileSystem from 'expo-file-system/legacy';
import {
  audiusGenres,
  audiusStreamFormat,
  fetchAudiusArtist,
  fetchAudiusArtistAlbums,
  fetchAudiusArtistTopTracks,
  fetchAudiusCollection,
  fetchAudiusCollections,
  fetchAudiusCollectionTracks,
  fetchAudiusCreators,
  fetchAudiusCreatorTracks,
  fetchAudiusNewReleases,
  fetchAudiusRelatedArtists,
  fetchAudiusTrack,
  fetchAudiusTrackDetails,
  fetchAudiusTracks,
  fetchAudiusTrending,
  prepareAudiusPlayback,
  resolveAudiusStream,
} from './providers/audius.js';
import { deezerProvider } from './providers/deezer.js';
import { radioProvider } from './providers/radio.js';
import { youtubeMusicProvider } from './providers/youtubeMusic.js';
import { remoteCatalogId, remotePlaceholder } from './remoteCatalog.js';
import { matchLocalTracks } from './localSearch.js';
import { losslessAudioFormat } from '../playback/audioFormat.js';

const audiusPrefix = 'audius:';
const importedFilename = /^[a-z0-9_-]+\.(?:mp3|m4a|aac|wav|flac)$/i;
const errors = {
  permission_denied: 'Esta pista ya no está disponible para reproducción pública.',
  missing_source: 'No se encuentra el archivo de audio de esta pista.',
  unsupported_provider: 'Este catálogo no está disponible.',
  network: 'No se pudo comprobar la reproducción. Comprueba tu conexión e inténtalo de nuevo.',
};

export class PlaybackUnavailableError extends Error {
  constructor(code) {
    super(errors[code]);
    this.name = 'PlaybackUnavailableError';
    this.code = code;
  }
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  throw Object.assign(new Error('Se canceló la reproducción.'), { name: 'AbortError' });
}

export const audiusProvider = Object.freeze({
  id: 'audius',
  name: 'Catálogo',
  genres: audiusGenres,
  capabilities: Object.freeze({
    playback: true,
    backgroundPlayback: true,
    downloads: false,
    streaming: true,
    search: true,
    artists: true,
    albums: true,
    playlists: true,
    trending: true,
    newReleases: true,
    artistRecommendations: true,
    streamFormat: audiusStreamFormat,
  }),
  searchTracks: fetchAudiusTracks,
  searchArtists: fetchAudiusCreators,
  searchCollections: fetchAudiusCollections,
  collectionTracks: fetchAudiusCollectionTracks,
  getCollection: fetchAudiusCollection,
  getTrack: fetchAudiusTrack,
  getTracks: fetchAudiusTrackDetails,
  getArtist: fetchAudiusArtist,
  artistTracks: fetchAudiusCreatorTracks,
  artistTopTracks: fetchAudiusArtistTopTracks,
  artistAlbums: fetchAudiusArtistAlbums,
  relatedArtists: fetchAudiusRelatedArtists,
  trending: fetchAudiusTrending,
  latest: fetchAudiusNewReleases,
  preparePlayback: (track, signal) => prepareAudiusPlayback(track.id, signal),
  async resolvePlayback(track, signal) {
    // A persisted stream URL or access flag is never used for authorization.
    const canonical = typeof track.id === 'string' && track.id.startsWith(audiusPrefix);
    const id = canonical ? track.id : track.externalId ?? track.id;
    let source;
    try {
      source = await resolveAudiusStream(id, signal);
    } catch {
      throwIfAborted(signal);
      throw new PlaybackUnavailableError('network');
    }
    if (!source) throw new PlaybackUnavailableError('permission_denied');
    return source;
  },
});

export const localMusicProvider = Object.freeze({
  id: 'local',
  name: 'Biblioteca local',
  capabilities: Object.freeze({
    playback: true,
    backgroundPlayback: true,
    downloads: false,
    streaming: false,
    localPlayback: true,
    search: true,
  }),
  async searchTracks(query, signal, offset = 0, { tracks = [] } = {}) {
    throwIfAborted(signal);
    const pageSize = 20;
    const localTracks = tracks.filter(track => getMusicProvider(track) === localMusicProvider);
    const matches = matchLocalTracks(localTracks, typeof query === 'string' ? query : '');
    const nextOffset = offset + pageSize;
    return { tracks: matches.slice(offset, nextOffset), nextOffset: nextOffset < matches.length ? nextOffset : null };
  },
  async resolvePlayback(track, signal) {
    if (Number.isInteger(track.source) && track.source > 0) return track.source;
    if (!track.source?.uri && Number.isInteger(track.source?.assetId) && track.source.assetId > 0) {
      return { assetId: track.source.assetId };
    }
    const uri = typeof track.source === 'string' ? track.source : track.source?.uri;
    // On Windows the recordings that come with the app are addresses of its own, not numbers.
    if (typeof uri === 'string' && uri.startsWith('/')) return { uri };
    const directory = FileSystem.documentDirectory && `${FileSystem.documentDirectory}music/`;
    const inMusicDirectory = directory && typeof uri === 'string' && uri.startsWith(directory);
    const filename = track.filename ?? (inMusicDirectory ? uri.slice(directory.length) : '');
    if (!directory || typeof filename !== 'string' || !importedFilename.test(filename)) {
      throw new PlaybackUnavailableError('missing_source');
    }
    const localUri = `${directory}${filename}`;
    const info = await FileSystem.getInfoAsync(localUri).catch(() => null);
    throwIfAborted(signal);
    if (!info?.exists || info.isDirectory) throw new PlaybackUnavailableError('missing_source');
    let format;
    if (/\.(flac|wav)$/i.test(filename) && info.size > 0) {
      const header = await FileSystem.readAsStringAsync(localUri, {
        encoding: FileSystem.EncodingType.Base64, position: 0, length: Math.min(info.size, 4096),
      }).then(value => losslessAudioFormat(Uint8Array.from(atob(value), char => char.charCodeAt(0)))).catch(() => null);
      if (header) format = { format: header, lossless: true };
    }
    return { uri: localUri, ...format };
  },
});

const providers = new Map([
  [audiusProvider.id, audiusProvider],
  [radioProvider.id, radioProvider],
  [youtubeMusicProvider.id, youtubeMusicProvider],
  [deezerProvider.id, deezerProvider],
  [localMusicProvider.id, localMusicProvider],
]);

export function getMusicProviderById(id = audiusProvider.id) {
  return providers.get(id) ?? null;
}

export function listMusicProviders() {
  return [...providers.values()];
}

export function registerMusicProvider(provider) {
  if (typeof provider?.id !== 'string' || !/^[a-z0-9_-]+$/.test(provider.id) || typeof provider.resolvePlayback !== 'function') {
    throw new TypeError('El catálogo debe tener un identificador y resolver la reproducción.');
  }
  if (providers.has(provider.id)) throw new Error('Este identificador de catálogo ya existe.');
  providers.set(provider.id, provider);
  return () => {
    if (providers.get(provider.id) === provider) providers.delete(provider.id);
  };
}

export function getMusicProvider(track) {
  if (!track) return null;
  const catalogId = remoteCatalogId(track.id);
  if (catalogId) return getMusicProviderById(catalogId);
  if (typeof track.id === 'string' && /^(?:audius|commons|archive|deezer|fma|jamendo|radio|youtube):/.test(track.id)) return null;
  return track.providerId ? getMusicProviderById(track.providerId) : localMusicProvider;
}

/** The provider of each of these ids that answers for it by `method`, with the ids it answers for. */
function byProvider(ids, method) {
  const groups = new Map();
  for (const id of new Set(ids)) {
    const provider = getMusicProviderById(remoteCatalogId(id));
    if (!provider?.[method]) continue;
    if (!groups.has(provider)) groups.set(provider, []);
    groups.get(provider).push(id);
  }
  return [...groups.entries()];
}

/** The songs of these ids that the device already knows, without asking any catalogue. */
export async function recallTracks(ids) {
  return (await Promise.all(byProvider(ids, 'recall').map(([provider, group]) => provider.recall(group)))).flat();
}

/**
 * The details of these songs. A catalogue that does not answer leaves its own pending, and one that has too many to ask for
 * leaves some out, unless `all` of them are wanted: those it did not get to are pending then.
 * @param {Iterable<string>} ids @param {AbortSignal} [signal] @param {{ all?: boolean }} [options]
 */
export async function getRemoteTracks(ids, signal, options) {
  const batches = byProvider(ids, 'getTracks');
  const results = await Promise.allSettled(batches.map(([provider, group]) => provider.getTracks(group, signal, options)));
  if (results.length && results.every(result => result.status === 'rejected')) throw results[0].reason;
  return results.flatMap((result, index) => result.status === 'fulfilled' ? result.value
    : batches[index][1].map(id => remotePlaceholder(id, true)));
}

export async function browseMusic({ providerId, mode = 'songs', query = '', entityId, offset = 0, tracks } = {}, signal) {
  throwIfAborted(signal);
  const provider = getMusicProviderById(providerId);
  if (!provider) throw new PlaybackUnavailableError('unsupported_provider');

  switch (mode) {
    case 'releases':
      return provider.latest?.(signal, offset) ?? { tracks: [], nextOffset: null };
    case 'artists':
      return provider.searchArtists?.(query, signal, offset) ?? { creators: [], nextOffset: null };
    case 'creator':
      return (provider.artistTopTracks ?? provider.artistTracks)?.call(provider, entityId, signal, offset)
        ?? { tracks: [], nextOffset: null };
    case 'artistAlbums':
      return provider.artistAlbums?.(entityId, signal, offset) ?? { collections: [], nextOffset: null };
    case 'related':
      return provider.relatedArtists?.(entityId, signal, offset) ?? { creators: [], nextOffset: null };
    case 'albums':
    case 'playlists':
      return provider.searchCollections?.(query, mode, signal, offset) ?? { collections: [], nextOffset: null };
    case 'collection':
      return provider.collectionTracks?.(entityId, signal, offset) ?? { tracks: [], nextOffset: null };
    case 'genre':
      return provider.trending?.({ genre: query || undefined, offset }, signal) ?? { tracks: [], nextOffset: null };
    default:
      return provider.searchTracks?.(query, signal, offset, { tracks }) ?? { tracks: [], nextOffset: null };
  }
}

export async function resolvePlayback(track, signal, options) {
  throwIfAborted(signal);
  const provider = getMusicProvider(track);
  if (!provider) throw new PlaybackUnavailableError(track ? 'unsupported_provider' : 'missing_source');
  const source = await provider.resolvePlayback(track, signal, options);
  throwIfAborted(signal);
  return source;
}
