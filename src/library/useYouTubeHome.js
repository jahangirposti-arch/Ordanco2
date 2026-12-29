import { useMemo } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { searchMusic } from '../services/youtubeMusic.js';
import { homeSeeds, interleave } from './homeSeeds.js';
import { nameKey } from './listeningStats.js';

/**
 * Home, from YouTube Music: the listener's artists imported as YouTube Music artists (portrait,
 * discography and related artists), the radio of the latest song, the radio of the top artist,
 * their new releases and artists like them. Every song is ready to play by its video. For someone who has not played
 * anything yet it is made of the artists they picked or follow (homeSeeds).
 */
const channelPattern = /^UC[\w-]{10,}$/;
const lifetime = 2 * 3600_000;
const seedCount = 6;

function words(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** A listened artist as a YouTube Music channel: its own when the songs came from YouTube Music, otherwise the exact name match. */
async function channelFor(artist, signal) {
  if (channelPattern.test(artist.id ?? '')) return artist.id;
  const page = await searchMusic(artist.name, 'artists', { signal });
  return page.entries.find(entry => words(entry.name) === words(artist.name))?.id ?? null;
}

async function importArtist(seed, signal) {
  const id = await channelFor(seed, signal);
  if (!id) return null;
  const [creator, albums, related, top] = await Promise.all([
    youtubeMusicProvider.getArtist(id, signal),
    youtubeMusicProvider.artistAlbums(id, signal),
    youtubeMusicProvider.relatedArtists(id, signal),
    youtubeMusicProvider.artistTopTracks(id, signal),
  ]);
  return creator ? { seed, creator, albums: albums.collections, related: related.creators, tracks: top.tracks } : null;
}

async function radioFor(track, signal) {
  const videoId = youtubeVideoId(track) ?? (await youtubeMusicProvider.findSong(track, { signal }))?.externalId;
  return videoId ? youtubeMusicProvider.radio(videoId, { signal }) : [];
}

function plays(count) {
  return count === 1 ? '1 escucha' : `${count} escuchas`;
}

/** Each artist is imported on its own: a new one among them does not ask for the others again. `undefined` is one that has not answered yet. */
const importsOf = results => ({
  list: results.map(result => (result.data === undefined && result.isError ? null : result.data)),
  fetching: results.some(result => result.isFetching), failed: results.length > 0 && results.every(result => result.isError),
});
const nobody = [];

export function useYouTubeHome({ summary, library, recentTracks, enabled }) {
  const client = useQueryClient();
  const { followedArtists: followed } = library;
  const { tastes } = library.preferences;
  const seeds = useMemo(() => homeSeeds({ topArtists: summary.topArtists, followed, tastes }, seedCount), [summary.topArtists, followed, tastes]);
  const latest = recentTracks.find(track => track?.title && !track.live && track.kind !== 'station') ?? null;

  const { list, fetching, failed } = useQueries({
    queries: seeds.map(seed => ({
      queryKey: ['youtube-home-artists', nameKey(seed.name)], enabled,
      staleTime: lifetime, gcTime: 2 * lifetime, retry: 1,
      queryFn: ({ signal }) => importArtist(seed, signal),
    })),
    combine: importsOf,
  });
  const imported = useMemo(() => {
    // The shelves are not made again with each one that arrives: they wait for the first ones, all but the slowest.
    if (list.filter(entry => entry === undefined).length > Math.min(1, list.length - 1)) return nobody;
    return list.map((entry, at) => entry && { ...entry, seed: seeds[at] }).filter(Boolean)
      // The same artist played from two catalogues is one here.
      .filter((entry, at, all) => all.findIndex(other => other.creator.id === entry.creator.id) === at);
  }, [list, seeds]);

  const forYou = useQuery({
    queryKey: ['youtube-home-radio', latest?.id],
    enabled: enabled && Boolean(latest),
    staleTime: lifetime, gcTime: 2 * lifetime, retry: 1,
    queryFn: ({ signal }) => radioFor(latest, signal),
  });

  // The radio of the top artist's best-known song, unless it is the song "Para ti" already follows.
  const top = imported[0];
  const becauseSeed = top?.tracks.find(track => track.id !== latest?.id) ?? null;
  const because = useQuery({
    queryKey: ['youtube-home-because', becauseSeed?.id],
    enabled: enabled && Boolean(becauseSeed),
    staleTime: lifetime, gcTime: 2 * lifetime, retry: 1,
    queryFn: ({ signal }) => radioFor(becauseSeed, signal),
  });

  return useMemo(() => {
    const known = new Set(imported.map(entry => entry.creator.id));
    const releases = [...new Map(imported.flatMap(entry => entry.albums).map(album => [album.id, album])).values()]
      .sort((a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0)).slice(0, 12);
    const similar = interleave(imported.map(entry => entry.related.filter(artist => !known.has(artist.id))
      .map(artist => ({ ...artist, detail: 'Como ' + entry.creator.name }))), 24);
    // Until a song is played there is none to follow: the best known ones of the artists that were picked.
    const forYouSongs = latest ? (forYou.data ?? []).filter(song => song.id !== latest.id).slice(0, 25)
      : interleave(imported.map(entry => entry.tracks.filter(song => youtubeVideoId(song))), 24);
    const forYouIds = new Set(forYouSongs.slice(0, 6).map(song => song.id));
    return {
      seed: latest,
      // Whether there is somebody to make Inicio of, or it is still being looked for.
      seeded: seeds.length > 0 && (imported.length > 0 || fetching || failed),
      forYou: forYouSongs,
      artists: imported.map(entry => ({ ...entry.creator, detail: entry.seed.plays ? plays(entry.seed.plays) : 'Artista' })),
      becauseArtist: top?.creator ?? null,
      becausePlayed: Boolean(top?.seed.plays),
      because: (because.data ?? []).filter(song => !forYouIds.has(song.id)).slice(0, 20),
      releases,
      similar: [...new Map(similar.map(artist => [artist.id, artist])).values()].slice(0, 12),
      loading: fetching || forYou.isFetching,
      failed: failed && (!latest || forYou.isError),
      retry: () => {
        client.refetchQueries({ queryKey: ['youtube-home-artists'], type: 'active', predicate: query => query.state.status === 'error' });
        if (latest) forYou.refetch();
      },
    };
  }, [client, failed, fetching, imported, seeds.length, forYou, because, latest, top]);
}
