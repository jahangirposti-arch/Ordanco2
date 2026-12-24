import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { searchMusic } from '../services/youtubeMusic.js';

/**
 * Home, from YouTube Music: the listener's artists imported as YouTube Music artists (portrait,
 * discography and related artists), the radio of the latest song, the radio of the top artist,
 * their new releases and artists like them. Every song is ready to play by its video.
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

/** Take one entry from each list in turn, so no single artist fills a shelf. */
function interleave(lists, limit) {
  const result = [];
  for (let round = 0; result.length < limit && lists.some(list => list.length > round); round++) {
    for (const list of lists) if (list[round] && result.length < limit) result.push(list[round]);
  }
  return result;
}

export function useYouTubeHome({ summary, recentTracks, enabled }) {
  const seeds = useMemo(() => summary.topArtists.filter(artist => artist.name).slice(0, seedCount)
    .map(({ id, name, plays: count }) => ({ id, name, plays: count })), [summary.topArtists]);
  const latest = recentTracks.find(track => track?.title && !track.live && track.kind !== 'station') ?? null;

  const artists = useQuery({
    queryKey: ['youtube-home-artists', seeds.map(seed => seed.id ?? seed.name)],
    enabled: enabled && seeds.length > 0,
    staleTime: lifetime, gcTime: 2 * lifetime, retry: 1,
    queryFn: async ({ signal }) => {
      const imported = await Promise.all(seeds.map(seed => importArtist(seed, signal).catch(() => null)));
      if (signal.aborted) throw Object.assign(new Error('Consulta cancelada'), { name: 'AbortError' });
      // The same artist played from two catalogues is one here.
      return imported.filter(Boolean).filter((entry, at, list) => list.findIndex(other => other.creator.id === entry.creator.id) === at);
    },
  });

  const forYou = useQuery({
    queryKey: ['youtube-home-radio', latest?.id],
    enabled: enabled && Boolean(latest),
    staleTime: lifetime, gcTime: 2 * lifetime, retry: 1,
    queryFn: ({ signal }) => radioFor(latest, signal),
  });

  // The radio of the top artist's best-known song, unless it is the song "Para ti" already follows.
  const top = artists.data?.[0];
  const becauseSeed = top?.tracks.find(track => track.id !== latest?.id) ?? null;
  const because = useQuery({
    queryKey: ['youtube-home-because', becauseSeed?.id],
    enabled: enabled && Boolean(becauseSeed),
    staleTime: lifetime, gcTime: 2 * lifetime, retry: 1,
    queryFn: ({ signal }) => radioFor(becauseSeed, signal),
  });

  return useMemo(() => {
    const imported = artists.data ?? [];
    const known = new Set(imported.map(entry => entry.creator.id));
    const releases = [...new Map(imported.flatMap(entry => entry.albums).map(album => [album.id, album])).values()]
      .sort((a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0)).slice(0, 12);
    const similar = interleave(imported.map(entry => entry.related.filter(artist => !known.has(artist.id))
      .map(artist => ({ ...artist, detail: 'Como ' + entry.creator.name }))), 24);
    const forYouSongs = (forYou.data ?? []).filter(song => song.id !== latest?.id).slice(0, 25);
    const forYouIds = new Set(forYouSongs.slice(0, 6).map(song => song.id));
    return {
      seed: latest,
      forYou: forYouSongs,
      artists: imported.map(entry => ({ ...entry.creator, detail: entry.seed.plays ? plays(entry.seed.plays) : 'Artista' })),
      becauseArtist: top?.creator ?? null,
      because: (because.data ?? []).filter(song => !forYouIds.has(song.id)).slice(0, 20),
      releases,
      similar: [...new Map(similar.map(artist => [artist.id, artist])).values()].slice(0, 12),
      loading: artists.isFetching || forYou.isFetching,
      failed: artists.isError && forYou.isError,
      retry: () => { artists.refetch(); forYou.refetch(); },
    };
  }, [artists, forYou, because, latest, top]);
}
