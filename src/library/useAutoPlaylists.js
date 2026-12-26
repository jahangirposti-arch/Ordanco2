import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { rememberYouTubeTracks, youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { getCollectionPage, getMusicHome } from '../services/youtubeMusic.js';
import { isYouTubeArtistId } from './listeningLibrary.js';

/**
 * Spotify's automatic playlists, made of YouTube Music and saved on the device so each stays the same for its
 * whole period, ready to come back to:
 * - "Descubrimiento semanal" (every Monday): popular songs of artists like yours you have never played.
 * - "Radar de novedades" (every Friday): the latest albums and singles of the artists you follow and play most.
 * - "Daylist" (each part of the day): a YouTube Music mood that fits the hour, mixed with your own radio.
 */
const storagePrefix = 'folio.auto.v1.';
const day = 24 * 3600_000;

/** A stable pseudo-random order for a period, so a playlist does not reshuffle every time it is built. */
function seeded(seedText) {
  let seed = [...seedText].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, seedText) {
  const random = seeded(seedText);
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/** The local date at which the current period started: Monday for the week, Friday for the radar. */
function periodStart(now, weekday) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setTime(date.getTime() - ((date.getDay() - weekday + 7) % 7) * day);
  return date.toISOString().slice(0, 10);
}

/** The part of the day, and the YouTube Music moods that fit it, best first. */
export function dayPart(now = Date.now()) {
  const hour = new Date(now).getHours();
  if (hour >= 5 && hour < 12) return { id: 'manana', label: 'mañana', moods: ['Energía', 'Sentirse bien', 'Entrenamiento'] };
  if (hour >= 12 && hour < 18) return { id: 'tarde', label: 'tarde', moods: ['Concentración', 'Sentirse bien', 'Desplazamientos diarios'] };
  if (hour >= 18 && hour < 23) return { id: 'noche', label: 'noche', moods: ['Fiesta', 'Amor', 'Relax'] };
  return { id: 'madrugada', label: 'madrugada', moods: ['Relax', 'Dormir', 'Triste'] };
}

/** One song after another from each list, so no single artist or source fills the playlist. */
function interleave(lists, limit) {
  const result = [];
  const seen = new Set();
  for (let index = 0; result.length < limit && lists.some(list => index < list.length); index++) {
    for (const list of lists) {
      const entry = list[index];
      if (entry && !seen.has(entry.id) && result.length < limit) {
        seen.add(entry.id);
        result.push(entry);
      }
    }
  }
  return result;
}

/** A few at a time, so YouTube Music is not asked for everything at once. */
async function mapLimited(items, limit, run) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]).catch(() => null);
    }
  }));
  return results;
}

/** The playlist stored for this period, or a new one built and stored. */
async function stored(kind, period, build) {
  const key = storagePrefix + kind;
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
    if (saved?.period === period && Array.isArray(saved.tracks) && saved.tracks.length) {
      return { ...saved, tracks: rememberYouTubeTracks(saved.tracks) };
    }
  } catch { /* rebuild */ }
  const playlist = { period, ...(await build()) };
  if (playlist.tracks.length) {
    rememberYouTubeTracks(playlist.tracks);
    AsyncStorage.setItem(key, JSON.stringify(playlist)).catch(() => {});
  }
  return playlist;
}

async function buildWeekly({ similar, heard, period, signal }) {
  const artists = similar.slice(0, 10);
  const pages = await mapLimited(artists, 3, artist => youtubeMusicProvider.artistTopTracks(artist.id, signal));
  const lists = pages.map(page => (page?.tracks ?? []).filter(track => youtubeVideoId(track) && !heard.has(track.id)).slice(0, 3));
  return { tracks: shuffle(interleave(lists, 30), 'weekly' + period), artists: artists.map(artist => artist.name) };
}

async function buildRadar({ artists, period, signal }) {
  const thisYear = new Date().getFullYear();
  const discographies = await mapLimited(artists.slice(0, 12), 3, artist => youtubeMusicProvider.artistAlbums(artist.id, signal));
  const releases = discographies.flatMap(page => (page?.collections ?? [])
    .filter(album => (album.releaseYear ?? 0) >= thisYear - 1).slice(0, 2))
    .sort((a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0)).slice(0, 10);
  const songs = await mapLimited(releases, 3, async album => (await getCollectionPage(album.id, { signal })).tracks.filter(track => youtubeVideoId(track)).slice(0, 3));
  return { tracks: interleave(songs.map(list => list ?? []), 30), releases: releases.map(album => album.title) };
}

async function buildDaylist({ chips, part, forYou, period, signal }) {
  const chip = part.moods.map(title => chips.find(item => item.title === title)).find(Boolean);
  let moodSongs = [];
  if (chip) {
    const page = await getMusicHome(chip.params, { signal });
    const playlist = page.shelves.flatMap(shelf => shelf.entries).find(entry => entry.kind === 'playlist');
    if (playlist) moodSongs = (await getCollectionPage(playlist.id, { signal })).tracks.filter(track => youtubeVideoId(track));
  }
  const mood = shuffle(moodSongs, 'daylist' + period).slice(0, 20);
  const yours = forYou.filter(track => youtubeVideoId(track)).slice(0, 12);
  // Two songs of the mood for each of yours.
  const tracks = [];
  for (let index = 0; tracks.length < 30 && (index < mood.length || index / 2 < yours.length); index += 2) {
    tracks.push(...mood.slice(index, index + 2));
    if (yours[index / 2]) tracks.push(yours[index / 2]);
  }
  return { tracks: interleave([tracks], 30), mood: chip?.title ?? null };
}

/**
 * The three playlists for Home. `youtube` is useYouTubeHome's data (similar artists, your artists, your radio)
 * and `chips` YouTube Music's moods; both are already loaded for Home. `now` comes from the screen's clock.
 */
export function useAutoPlaylists({ library, youtube, chips, now, enabled = true }) {
  const week = periodStart(now, 1);
  const friday = periodStart(now, 5);
  const part = dayPart(now);
  const today = new Date(now).toISOString().slice(0, 10);
  const heard = new Set(library.history.map(entry => entry.track.id));
  const followed = library.followedArtists.filter(artist => isYouTubeArtistId(artist.id));
  const radarArtists = [...followed, ...youtube.artists].filter((artist, index, list) => list.findIndex(other => other.id === artist.id) === index);

  const weekly = useQuery({ queryKey: ['auto-weekly', week], staleTime: Infinity, gcTime: Infinity,
    enabled: enabled && youtube.similar.length > 0,
    queryFn: ({ signal }) => stored('weekly', week, () => buildWeekly({ similar: youtube.similar, heard, period: week, signal })) });
  const radar = useQuery({ queryKey: ['auto-radar', friday, radarArtists.length], staleTime: Infinity, gcTime: Infinity,
    enabled: enabled && radarArtists.length > 0,
    queryFn: ({ signal }) => stored('radar', friday, () => buildRadar({ artists: radarArtists, period: friday, signal })) });
  const daylist = useQuery({ queryKey: ['auto-daylist', today, part.id], staleTime: Infinity, gcTime: Infinity,
    enabled: enabled && chips.length > 0,
    queryFn: ({ signal }) => stored('daylist', today + ':' + part.id, () => buildDaylist({ chips, part, forYou: youtube.forYou, period: today + part.id, signal })) });

  const playlists = [];
  if (daylist.data?.tracks.length) {
    playlists.push({ id: 'auto:daylist', title: `Tu ${part.label}${daylist.data.mood ? ' de ' + daylist.data.mood.toLowerCase() : ''}`,
      kind: 'Daylist', tracks: daylist.data.tracks,
      caption: `Daylist: cambia con la hora del día. Ahora, ${daylist.data.mood ? daylist.data.mood.toLowerCase() : 'música nueva'} mezclada con tu radio.` });
  }
  if (weekly.data?.tracks.length) {
    playlists.push({ id: 'auto:weekly', title: 'Descubrimiento semanal', kind: 'Cada lunes', tracks: weekly.data.tracks,
      caption: `Canciones que aún no has escuchado de artistas parecidos a los tuyos${weekly.data.artists?.length ? ', como ' + weekly.data.artists.slice(0, 3).join(', ') : ''}. Cambia cada lunes.` });
  }
  if (radar.data?.tracks.length) {
    playlists.push({ id: 'auto:radar', title: 'Radar de novedades', kind: 'Cada viernes', tracks: radar.data.tracks,
      caption: 'Lo último de los artistas que sigues y los que más escuchas. Cambia cada viernes.' });
  }
  return { playlists, loading: weekly.isFetching || radar.isFetching || daylist.isFetching };
}
