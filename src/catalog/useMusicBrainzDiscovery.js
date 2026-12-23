import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { discoverySeeds, relatedToFavorites } from '../library/recommendations.js';
import { getArtistCatalog, getMusicEntity, rememberMusicEntities } from '../library/deviceLibrary.js';
import { isPrivateSession } from '../library/listeningLibrary.js';
import { getArtist, getArtistReleaseGroups, isMbid, isMusicBrainzConfigured, searchArtists, searchRecordings } from '../services/musicBrainzService.js';
import { searchKey } from './localSearch.js';

const quote = value => '"' + value.replace(/["\\]/g, character => '\\' + character) + '"';
const musicalRelation = /member of band|collaboration|supporting musician|conductor position|vocal supporting musician|instrumental supporting musician|founder/i;
const empty = { artists: [], albums: [], songs: [], fromFavorites: [] };
const unique = entries => [...new Map(entries.filter(Boolean).map(entry => [entry.id, entry])).values()];

async function resolveArtist(seed, signal) {
  if (isMbid(seed.artistId)) return { mbid: seed.artistId, name: seed.name };
  const page = await searchArtists('artist:' + quote(seed.name), signal);
  const matches = page.creators.filter(artist => searchKey(artist.name) === searchKey(seed.name));
  return matches.length === 1 ? matches[0] : null;
}

async function loadDiscovery(seeds, signal, offline) {
  const songs = [], albums = [], artists = [], fromFavorites = [];
  const resolved = new Set();
  const entities = [];
  let lastError;
  async function read(request, fallback) {
    try { return await request; } catch (error) {
      if (signal?.aborted) throw error;
      lastError = error;
      return fallback;
    }
  }
  for (const seed of seeds.artists) {
    signal?.throwIfAborted?.();
    const seedArtist = offline ? { mbid: seed.artistId, name: seed.name } : await read(resolveArtist(seed, signal), null);
    if (!isMbid(seedArtist?.mbid) || resolved.has(seedArtist.mbid)) continue;
    resolved.add(seedArtist.mbid);
    const id = seedArtist.mbid;
    // Enqueue one background request at a time so a listener's search gets the next available slot.
    const detail = await read(offline ? getMusicEntity('musicbrainz:artist:' + id) : getArtist(id, signal), null);
    const groups = await read(offline ? getArtistCatalog(id, 'mb-album') : getArtistReleaseGroups(id, signal), []);
    const recordings = await read(offline ? getArtistCatalog(id, 'mb-recording')
      : searchRecordings('arid:' + id, signal).then(page => page.tracks), []);
    const releases = groups.filter(group => !group.primaryType || group.primaryType === 'Album' || group.primaryType === 'EP')
      .slice(0, 8).map(group => ({ ...group, artist: group.artist || seedArtist.name, artistId: group.artistId || id }));
    albums.push(...releases);
    songs.push(...recordings);
    if (seed.favoriteSong) fromFavorites.push(...recordings);
    if (detail) {
      entities.push(detail);
      artists.push(...(detail.related ?? []).filter(other => musicalRelation.test(other.relation ?? '')));
    }
  }
  if (!offline && seeds.genre && artists.length < 2) {
    const genre = seeds.genre === 'clasica' ? 'classical' : seeds.genre;
    const page = await read(searchArtists('tag:' + quote(genre), signal), { creators: [] });
    artists.push(...page.creators);
  }
  const unfamiliar = unique(artists).filter(artist => !resolved.has(artist.mbid));
  if (!offline && unfamiliar.length) {
    const related = unfamiliar[0];
    const page = await read(searchRecordings('arid:' + related.mbid, signal), { tracks: [] });
    songs.unshift(...page.tracks.slice(0, 4));
  }
  if (lastError && !albums.length && !songs.length && !unfamiliar.length) throw lastError;
  if (!offline && !signal?.aborted) await read(rememberMusicEntities(unique([...entities, ...unfamiliar, ...albums, ...songs])), undefined);
  return { songs: unique(songs), albums: unique(albums), artists: unfamiliar, fromFavorites: unique(fromFavorites) };
}

export function useMusicBrainzDiscovery(library, savedTracks, deviceTracks, active) {
  const client = useQueryClient();
  const seeds = useMemo(() => discoverySeeds(library, savedTracks),
    [library, savedTracks]);
  const enabled = Boolean(seeds.artists.length || seeds.genre);
  const local = useQuery({
    queryKey: ['local-music-discovery', seeds], enabled, networkMode: 'always',
    queryFn: ({ signal }) => loadDiscovery(seeds, signal, true), staleTime: 10 * 60_000, retry: false,
  });
  const remote = useQuery({
    queryKey: ['musicbrainz-discovery', seeds],
    enabled: active && enabled && isMusicBrainzConfigured() && !isPrivateSession(library),
    queryFn: ({ signal }) => loadDiscovery(seeds, signal, false),
    staleTime: 12 * 60 * 60_000, gcTime: 24 * 60 * 60_000, retry: false, refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!active) void client.cancelQueries({ queryKey: ['musicbrainz-discovery'] });
  }, [active, client]);
  const discovery = remote.data ?? local.data ?? empty;
  return useMemo(() => {
    const history = library.preferences.historyEnabled ? library.history : [];
    const known = new Set([...library.hidden, ...library.saved, ...history.map(entry => entry.track.id)]);
    const knownMbids = new Set([...savedTracks, ...history.map(entry => entry.track)]
      .map(track => track.musicBrainzId ?? track.mbid).filter(Boolean));
    const followed = new Set(library.followedArtists.map(artist => artist.id));
    const likedAlbums = new Set(library.savedAlbums.map(album => album.id));
    const localSuggestions = relatedToFavorites(deviceTracks, savedTracks);
    const favorites = unique([...discovery.fromFavorites, ...localSuggestions])
      .filter(song => !known.has(song.id) && !knownMbids.has(song.mbid ?? song.musicBrainzId)).slice(0, 8);
    const favoriteIds = new Set(favorites.map(song => song.id));
    return {
      artists: discovery.artists.filter(artist => !followed.has(artist.id)).slice(0, 8),
      albums: discovery.albums.filter(album => !likedAlbums.has(album.id)).slice(0, 8),
      songs: discovery.songs.filter(song => !known.has(song.id) && !knownMbids.has(song.mbid) && !favoriteIds.has(song.id)).slice(0, 8),
      fromFavorites: favorites,
    };
  }, [discovery, library.hidden, library.saved, library.history, library.preferences.historyEnabled,
    library.followedArtists, library.savedAlbums, savedTracks, deviceTracks]);
}
