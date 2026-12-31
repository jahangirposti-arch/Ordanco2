import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { keepCover } from '../../library/videoThumbnails.js';
import { asHeard, dropHeard, findHeard, learnAlbum, soundOf } from '../../services/songVersions.js';
import { getYouTubeAudio, keepsToVisiblePlayer } from '../../services/youtubeAudio.js';
import { youtubeVideoId } from '../../services/youtubeData.js';
import { cleanYouTubeCredit } from '../../services/youtubeCredit.js';
import { catalogHealth } from '../../services/youtubeHealth.js';
import { findSameSong, getArtistPage, getArtistRadio, getCollectionPage, getRadio, getSong, getSongs, matchWords, searchMusic, searchYouTubePage, songsPerRequest } from '../../services/youtubeMusic.js';
import { withReserve } from '../reserve.js';
import { remotePlaceholder } from '../remoteCatalog.js';
import { isDeezerOffset, searchDeezer } from './deezer.js';

/**
 * YouTube Music as a catalog: search songs, albums, artists and playlists, open albums and artists, and play
 * the audio of each song directly by its video, in the background and on the lock screen. What sounds is the song
 * of the record, also when the catalogue gives it by its music video (songVersions.js).
 * Personal use only: YouTube's terms do not allow third-party audio playback.
 */
const storageKey = 'folio.youtube.tracks.v1';
const rememberedLimit = 800;
const pageLifetime = 10 * 60_000;
const preparedLifetime = 10 * 60_000;

// Songs the app has shown, so a restored queue, history or favourite has its details without asking YouTube.
const known = new Map();
let loading = null;
let saveTimer = null;

// The map keeps insertion order: the oldest song comes first and is the first forgotten.
function forgetOldest() {
  while (known.size > rememberedLimit) known.delete(known.keys().next().value);
}

/** Waits for the songs stored on the device, so that what comes next is compared with them. */
export function loadKnown() {
  loading ??= AsyncStorage.getItem(storageKey).then(raw => {
    const stored = JSON.parse(raw ?? '[]');
    // Songs remembered before the stored ones arrived are newer, so they stay at the recent end.
    const recent = [...known.values()];
    known.clear();
    for (const track of Array.isArray(stored) ? stored : []) {
      if (youtubeVideoId(track)) known.set(track.id, { ...track, artist: cleanYouTubeCredit(track.artist) });
    }
    for (const track of recent) keep(track);
    forgetOldest();
  }).catch(() => {});
  return loading;
}

/** Puts a song at the recent end. It never changes the cover of its album for a still of its video. */
function keep(track) {
  const kept = keepCover(track, known.get(track.id));
  known.delete(track.id);
  known.set(track.id, kept);
  return kept;
}

/** Remembers these songs, and gives them back with the covers they are known by: those are the ones to show and to play. */
export function rememberYouTubeTracks(tracks) {
  const kept = tracks.map(track => (youtubeVideoId(track) && track.title ? asHeard(keep(track)) : track));
  forgetOldest();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    loadKnown().then(() => AsyncStorage.setItem(storageKey, JSON.stringify([...known.values()]))).catch(() => {});
  }, 2000);
  return kept;
}

/** The same, for songs that have just arrived from YouTube. */
async function remembered(tracks) {
  await loadKnown();
  return rememberYouTubeTracks(tracks);
}

// One artist page answers three tabs: popular songs, discography and similar artists.
const artistPages = new Map();

function artistPage(id, signal) {
  const cached = artistPages.get(id);
  if (cached && cached.at > Date.now() - pageLifetime) return cached.page;
  const page = getArtistPage(id, { signal });
  artistPages.set(id, { at: Date.now(), page });
  page.catch(() => { if (artistPages.get(id)?.page === page) artistPages.delete(id); });
  return page;
}

const prepared = new Map();

function audioFor(videoId, signal) {
  return getYouTubeAudio(videoId, { platform: Platform.OS, signal }).then(source => ({
    ...source,
    // The catalog name already says YouTube Music.
    format: source.format?.replace(/^YouTube · /, ''),
    fallbackFormat: source.fallbackFormat?.replace(/^YouTube · /, ''),
  }));
}

/** A song with what the device knows of it, for one that comes from the library with less. */
const withKnown = track => ({ ...known.get(track.id), ...track });

/** The audio of a song: the one of its record, and the one of its video when there is no other or it is no longer there. */
async function audioOf(track, signal) {
  const own = youtubeVideoId(track);
  await loadKnown();
  const heard = await findHeard(withKnown(track), { signal });
  if (heard === own) return audioFor(own, signal);
  try {
    return await audioFor(heard, signal);
  } catch (error) {
    if (signal?.aborted || !error?.videoGone) throw error;
    dropHeard(track);
    return audioFor(own, signal);
  }
}

const firstPage = offset => !offset;

// How long a search waits for YouTube Music alone.
const patience = 5000;

/** What the reserve finds: Deezer, and for songs also the uploads of YouTube's ordinary page, where there are things Deezer does not have. */
async function searchReserve(term, mode, signal, offset) {
  const [page, uploads] = await Promise.all([
    searchDeezer(mode, term, { signal, offset }).catch(() => null),
    mode === 'songs' && firstPage(offset) ? searchYouTubePage(term, { signal }).catch(() => []) : [],
  ]);
  const songs = page?.entries ?? [];
  if (!page && !uploads.length) return null;
  // An upload is called after the song it is of: "Artista - Título (Vídeo oficial)".
  const names = mode === 'songs' ? songs.map(song => [matchWords(song.title), matchWords(song.primaryArtist)]) : [];
  const others = uploads.filter(upload => {
    const called = matchWords(`${upload.title} ${upload.artist}`);
    return !names.some(([title, artist]) => title && called.includes(title) && called.includes(artist));
  });
  return { entries: [...songs, ...others], continuation: page?.nextOffset ?? null, reserve: true };
}

async function searchPage(query, mode, signal, offset) {
  const term = typeof query === 'string' ? query.trim() : '';
  if (!term) return { entries: [], continuation: null };
  if (isDeezerOffset(offset)) return await searchReserve(term, mode, signal, offset) ?? { entries: [], continuation: null };
  const ask = () => searchMusic(term, mode, { signal, continuation: firstPage(offset) ? undefined : offset });
  // A list that was begun goes on in its own catalogue.
  return firstPage(offset) ? withReserve(ask, () => searchReserve(term, mode, signal), { health: catalogHealth, signal, patience }) : ask();
}

// A page says when it is of the reserve, for the screen to say it.
const pageOf = (key, entries, { continuation, reserve }) => ({ [key]: entries, nextOffset: continuation, ...(reserve ? { reserve } : {}) });

/** Forget the songs and pages the app has shown. It is only the memory: what is stored is erased apart (eraseData.js). */
export function forgetYouTubeTracks() {
  clearTimeout(saveTimer);
  known.clear();
  artistPages.clear();
  prepared.clear();
  loading = Promise.resolve();
}

export const youtubeMusicProvider = Object.freeze({
  id: 'youtube',
  name: 'Catálogo',
  searchTimeout: 15_000,
  capabilities: Object.freeze({
    playback: true,
    backgroundPlayback: true,
    downloads: false,
    streaming: true,
    search: true,
    artists: true,
    albums: true,
    playlists: true,
    artistRecommendations: true,
  }),
  async searchTracks(query, signal, offset = 0) {
    const page = await searchPage(query, 'songs', signal, offset);
    return pageOf('tracks', await remembered(page.entries), page);
  },
  async searchArtists(query, signal, offset = 0) {
    const page = await searchPage(query, 'artists', signal, offset);
    return pageOf('creators', page.entries, page);
  },
  async searchCollections(query, mode, signal, offset = 0) {
    const page = await searchPage(query, mode === 'playlists' ? 'playlists' : 'albums', signal, offset);
    return pageOf('collections', page.entries, page);
  },
  async collectionTracks(id, signal, offset = 0) {
    const page = await getCollectionPage(id, { signal, continuation: firstPage(offset) ? undefined : offset });
    // Not waited for: the page is shown, and a song that is played before it is known waits for it.
    learnAlbum(page.audioList, page.tracks);
    return { tracks: await remembered(page.tracks), nextOffset: page.continuation };
  },
  async getCollection(id, signal) {
    return (await getCollectionPage(id, { signal })).collection;
  },
  async getArtist(id, signal) {
    return (await artistPage(id, signal)).creator;
  },
  // The first page is the artist page's top songs; the next ones come from the playlist with all of them.
  async artistTopTracks(id, signal, offset = 0) {
    if (firstPage(offset)) {
      const page = await artistPage(id, signal);
      return { tracks: await remembered(page.tracks), nextOffset: page.songsBrowseId ? 'songs:' + page.songsBrowseId : null };
    }
    const [kind, value] = [String(offset).slice(0, String(offset).indexOf(':')), String(offset).slice(String(offset).indexOf(':') + 1)];
    const page = kind === 'songs' ? await getCollectionPage(value, { signal }) : await getCollectionPage(null, { signal, continuation: value });
    return { tracks: await remembered(page.tracks), nextOffset: page.continuation ? 'more:' + page.continuation : null };
  },
  async artistAlbums(id, signal) {
    return { collections: (await artistPage(id, signal)).albums, nextOffset: null };
  },
  async relatedArtists(id, signal) {
    return { creators: (await artistPage(id, signal)).related, nextOffset: null };
  },
  /**
   * An artist's radio, as YouTube Music's "Radio" button plays it: the artist's songs mixed with artists like
   * them. Without that radio, the radio of the artist's most popular song.
   */
  async artistRadio(id, { signal } = {}) {
    const page = await artistPage(id, signal);
    const songs = page.radio ? await getArtistRadio(page.radio, { signal }) : [];
    if (songs.length) return remembered(songs);
    const lead = page.tracks.find(track => track.externalId);
    return lead ? remembered([lead, ...(await youtubeMusicProvider.radio(lead.externalId, { signal }))]) : [];
  },
  /** Songs that follow `videoId` on YouTube Music's radio, without the song itself. */
  async radio(videoId, { signal } = {}) {
    await loadKnown();
    // The radio of a video is made of videos, and the one of the song of its record, of songs.
    const seed = await findHeard(withKnown({ id: 'youtube:' + videoId }), { signal });
    const songs = await getRadio(seed, { signal });
    return (await remembered(songs)).filter(song => song.externalId !== videoId && song.externalId !== seed);
  },
  /** The YouTube Music song for a track from another catalog, to start its radio. */
  async findSong(track, { signal } = {}) {
    const song = await findSameSong(track, { signal });
    return song ? (await remembered([song]))[0] : song;
  },
  /** Those of these songs that the device remembers. */
  async recall(ids) {
    await loadKnown();
    return ids.flatMap(id => (known.has(id) ? asHeard(known.get(id)) : []));
  },
  /** With `all`, every song: the ones there was no time for are pending, and those that are not in the answer do not exist. */
  async getTracks(ids, signal, { all = false } = {}) {
    const found = await youtubeMusicProvider.recall(ids);
    let missing = ids.filter(id => !known.has(id) && youtubeVideoId({ id }));
    const fetched = [];
    for (let start = 0, total = missing.length; all && start < total; start += songsPerRequest) {
      const videoIds = missing.slice(start, start + songsPerRequest).map(id => youtubeVideoId({ id }));
      try {
        fetched.push(...await getSongs(videoIds, { signal }));
      } catch (error) {
        // What has arrived is not thrown away for what has not.
        if (!fetched.length) throw error;
        break;
      }
    }
    const got = new Set(fetched.map(song => song.id));
    missing = missing.filter(id => !got.has(id));
    // One by one, a few: the videos that are not in the catalogue of songs only answer like this.
    const answered = new Set();
    for (let index = 0; index < Math.min(12, missing.length) && !signal?.aborted; index += 4) {
      const group = missing.slice(index, index + 4);
      const batch = await Promise.allSettled(group.map(id => getSong(youtubeVideoId({ id }), { signal })));
      batch.forEach((result, at) => {
        if (result.status !== 'fulfilled') return;
        if (result.value) fetched.push(result.value);
        answered.add(group[at]);
      });
    }
    const songs = [...found, ...rememberYouTubeTracks(fetched)];
    return all ? [...songs, ...missing.filter(id => !answered.has(id)).map(id => remotePlaceholder(id, true))] : songs;
  },
  async getTrack(id, signal) {
    return (await youtubeMusicProvider.getTracks([id], signal))[0] ?? null;
  },
  preparePlayback(track) {
    const videoId = youtubeVideoId(track);
    if (!videoId || prepared.get(videoId)?.at > Date.now() - preparedLifetime) return prepared.get(videoId)?.source ?? Promise.resolve(null);
    const source = audioOf(track);
    prepared.set(videoId, { at: Date.now(), source, video: soundOf(track) === 'video' });
    source.catch(() => { if (prepared.get(videoId)?.source === source) prepared.delete(videoId); });
    return source;
  },
  async resolvePlayback(track, signal) {
    const videoId = youtubeVideoId(track);
    if (!videoId) throw Object.assign(new Error('Esta canción no tiene un identificador válido.'), { name: 'PlaybackUnavailableError' });
    const ready = prepared.get(videoId);
    prepared.delete(videoId);
    // Not the one that was ready if the listener wants now the other recording of the song.
    if (ready && ready.at > Date.now() - preparedLifetime && ready.video === (soundOf(track) === 'video') && !keepsToVisiblePlayer()) {
      const source = await ready.source.catch(() => null);
      if (source) return source;
    }
    return audioOf(track, signal);
  },
});
