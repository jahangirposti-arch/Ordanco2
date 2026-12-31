import { askDeezer } from '../../services/deezerService.js';
import { isSameRecording, isrcCode, matchKey } from '../../services/recordingMatch.js';
import { isSameSong } from '../../services/youtubeMusic.js';
import { splitTitle } from '../cleanTitle.js';
import { hasAlternateVersionLabel } from '../recordingVersions.js';
import { remotePlaceholder } from '../remoteCatalog.js';
import { audienceText, ownerName, plainAbout, plainTitle } from '../unbranded.js';

/**
 * Deezer as a catalogue: the reserve of YouTube Music, which answers in its place when that one does not (youtubeMusic.js).
 * Its public API gives songs, albums, artists and playlists, but not their audio: a song of its own sounds through the same
 * recording on YouTube or in another place (services/reserveAudio.js) and, when there is none, as the piece of half a minute
 * that Deezer lets anybody hear.
 */
const pageSize = 25;
const songIds = /^deezer:(\d{1,15})$/;
const albumTypes = { single: 'Sencillo', ep: 'EP', compile: 'Recopilatorio' };
const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });

const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
const lastNumber = id => /(\d{1,15})$/.exec(String(id ?? ''))?.[1] ?? '0';
const offsetOf = offset => Number(/^deezer:(\d{1,6})$/.exec(String(offset))?.[1]) || 0;
/** Whether a place in a list is of Deezer, and not of the catalogue it stands in for. */
export const isDeezerOffset = offset => /^deezer:\d+$/.test(String(offset));
const all = list => [...new Map(list.filter(Boolean).map(entry => [entry.id, entry])).values()];

/** `of` is 'cover' for a record and 'picture' for a person or a playlist. Without a picture, Deezer gives an address with nothing in it. */
function pictures(raw, of) {
  const [small, medium, large] = ['medium', 'big', 'xl'].map(size => raw?.[`${of}_${size}`]).map(url => (/^https:\/\/(?!.*\/(?:artist|cover|playlist)\/\/)/.test(url ?? '') ? url : undefined));
  if (!medium) return {};
  const known = list => list.filter(Boolean);
  return { artworkUrl: medium, artworkUrls: known([medium, large, small]), artworkLargeUrls: known([large, medium]), thumbnailUrl: small ?? medium, thumbnailUrls: known([small, medium]) };
}

const artistId = raw => (Number.isSafeInteger(raw?.id) && raw.id > 0 ? 'deezer:artist:' + raw.id : undefined);

/** A song. Those of an album come without the album they are in: `album` is it. */
function songOf(raw, album = raw?.album) {
  const title = text(raw?.title) || text(raw?.title_short);
  const primaryArtist = text(raw?.artist?.name);
  if (!Number.isSafeInteger(raw?.id) || raw.id <= 0 || !title || !primaryArtist) return null;
  const credits = [...new Set((Array.isArray(raw.contributors) ? raw.contributors : []).map(entry => text(entry?.name)).filter(Boolean))];
  return {
    id: 'deezer:' + raw.id, providerId: 'deezer', externalId: String(raw.id), kind: 'song', title,
    artist: credits.length > 1 ? credits.join(' & ') : primaryArtist, primaryArtist, creatorId: artistId(raw.artist),
    album: text(album?.title) || undefined, albumId: Number.isSafeInteger(album?.id) ? 'deezer:album:' + album.id : undefined,
    duration: raw.duration > 0 ? Number(raw.duration) : undefined, isrc: text(raw.isrc) || undefined, availability: 'public', ...pictures(album, 'cover'),
  };
}

function albumOf(raw, artist = raw?.artist) {
  const title = text(raw?.title);
  if (!Number.isSafeInteger(raw?.id) || !title) return null;
  return { id: 'deezer:album:' + raw.id, providerId: 'deezer', kind: 'album', title, artist: text(artist?.name) || undefined, creatorId: artistId(artist),
    typeLabel: albumTypes[raw.record_type], releaseYear: Number(/^(\d{4})-/.exec(raw.release_date ?? '')?.[1]) || undefined, trackCount: raw.nb_tracks || undefined,
    description: '', ...pictures(raw, 'cover') };
}

function playlistOf(raw) {
  const title = text(raw?.title);
  if (!Number.isSafeInteger(raw?.id) || !title) return null;
  return { id: 'deezer:playlist:' + raw.id, providerId: 'deezer', kind: 'playlist', title: plainTitle(title), artist: ownerName(text(raw.user?.name ?? raw.creator?.name)) || undefined,
    trackCount: raw.nb_tracks || undefined, description: plainAbout(text(raw.description)), ...pictures(raw, 'picture') };
}

function artistOf(raw) {
  const name = text(raw?.name);
  const id = artistId(raw);
  if (!id || !name) return null;
  return { id, providerId: 'deezer', name, subscribers: raw.nb_fan > 0 ? audienceText(`${compact.format(raw.nb_fan)} seguidores`) : undefined, ...pictures(raw, 'picture') };
}

/** One page of a list, and where the next one starts. */
async function page(path, read, offset, options) {
  const from = offsetOf(offset);
  const data = await askDeezer(`${path}${path.includes('?') ? '&' : '?'}limit=${pageSize}&index=${from}`, options);
  if (!Array.isArray(data?.data)) throw new Error('El catálogo ha devuelto una respuesta incompleta.');
  return { entries: all(data.data.map(entry => read(entry))), nextOffset: data.next ? 'deezer:' + (from + pageSize) : null };
}

const readers = { songs: ['track', songOf], albums: ['album', albumOf], artists: ['artist', artistOf], playlists: ['playlist', playlistOf] };

/** A page of what Deezer finds. @param {'songs' | 'albums' | 'artists' | 'playlists'} mode */
export function searchDeezer(mode, query, { offset, ...options } = {}) {
  const [kind, read] = readers[mode] ?? readers.songs;
  return page(`search/${kind}?` + new URLSearchParams({ q: text(query).slice(0, 150) }), read, offset, options);
}

const plural = (key, { entries, nextOffset }) => ({ [key]: entries, nextOffset });

/** What everybody listens to: what Home shows while the main catalogue does not answer. */
export async function deezerHome(options) {
  const data = await askDeezer('chart/0?limit=30', options);
  const shelves = [
    ['Lo más escuchado ahora', data?.tracks?.data, songOf], ['Álbumes del momento', data?.albums?.data, albumOf],
    ['Artistas del momento', data?.artists?.data, artistOf], ['Playlists del momento', data?.playlists?.data, playlistOf],
  ].map(([title, list, read]) => ({ title, entries: all((Array.isArray(list) ? list : []).map(entry => read(entry))) }));
  return shelves.filter(shelf => shelf.entries.length);
}

/** The same recording among what was found or, at least, the same song that is not a concert or a remix of it. */
const sameAs = (track, songs) => songs.find(song => isSameRecording(track, song))
  ?? songs.find(song => isSameSong(track, song) && hasAlternateVersionLabel(song.title) === hasAlternateVersionLabel(track.title));

/**
 * The half minute of a song that Deezer gives to hear, or null. Its links last for some minutes, so each one is asked for when it
 * is going to sound. A song of another catalogue is looked for first by its title, its artist and its length.
 */
export async function deezerExcerpt(track, { signal, fetchImpl } = {}) {
  const own = songIds.exec(track?.id ?? '')?.[1];
  const same = own ? null : sameAs(track, (await searchDeezer('songs', `${track.title} ${track.primaryArtist || track.artist}`, { signal, fetchImpl })).entries);
  const id = own ?? same?.externalId;
  if (!id) return null;
  const uri = text((await askDeezer('track/' + id, { signal, fetchImpl, fresh: true }))?.preview);
  return /^https:\/\/[\w.-]+\.dzcdn\.net\//.test(uri) ? { uri, format: 'Fragmento de 30 s' } : null;
}

// Another cut of a song has another code, and nothing of this can be said of it.
const sameCut = (track, song) => !(track.duration > 0 && song.duration > 0) || Math.abs(track.duration - song.duration) <= 4;
// "Thriller" and "Thriller (Super Deluxe Edition)" are the same record, and not a collection of successes that has the song too.
const albumKey = title => matchKey(splitTitle(title).name);
const onRecordOf = (track, title) => !track.album || albumKey(track.album) === albumKey(title);
const dayOf = value => (/^[1-9]\d{3}-(?!00)\d{2}-(?!00)\d{2}$/.test(value ?? '') ? value : undefined);

/**
 * What the record of a song says and its entry in the catalogue does not: the code of the recording, the album, the day it came out,
 * the label, the genre and the tempo. Null when that same recording is not there; and when it is, but in another record, nothing is
 * said of that one.
 */
export async function deezerFacts(track, options = {}) {
  const missing = error => { if (error?.status === 404) return null; throw error; };
  const own = songIds.exec(track?.id ?? '')?.[1];
  const code = isrcCode(track?.isrc);
  let raw = own ? await askDeezer('track/' + own, options) : code ? await askDeezer('track/isrc:' + code, options).catch(missing) : null;
  if (!raw) {
    const found = (await searchDeezer('songs', `${track.title} ${track.primaryArtist || track.artist}`, options)).entries.filter(entry => sameCut(track, entry));
    const same = sameAs(track, found.filter(entry => onRecordOf(track, entry.album))) ?? sameAs(track, found);
    if (!same) return null;
    raw = await askDeezer('track/' + same.externalId, options);
  }
  const album = Number.isSafeInteger(raw.album?.id) ? await askDeezer('album/' + raw.album.id, options).catch(() => null) : null;
  const genres = (Array.isArray(album?.genres?.data) ? album.genres.data : []).map(genre => text(genre?.name)).filter(Boolean);
  const title = text(album?.title ?? raw.album?.title);
  return {
    isrc: isrcCode(raw.isrc) ?? undefined, genres: genres.length ? genres : undefined, tempo: raw.bpm > 0 ? Math.round(raw.bpm) : undefined,
    ...(onRecordOf(track, title) ? { album: title || undefined, releaseDate: dayOf(raw.release_date) ?? dayOf(album?.release_date), label: text(album?.label) || undefined } : {}),
  };
}

export const deezerProvider = Object.freeze({
  id: 'deezer',
  name: 'Catálogo',
  searchTimeout: 12_000,
  capabilities: Object.freeze({
    playback: true, backgroundPlayback: true, downloads: false, streaming: true, search: true, artists: true, albums: true, playlists: true, artistRecommendations: true,
  }),
  searchTracks: async (query, signal, offset) => plural('tracks', await searchDeezer('songs', query, { signal, offset })),
  searchArtists: async (query, signal, offset) => plural('creators', await searchDeezer('artists', query, { signal, offset })),
  searchCollections: async (query, mode, signal, offset) => plural('collections', await searchDeezer(mode === 'playlists' ? 'playlists' : 'albums', query, { signal, offset })),
  async collectionTracks(id, signal, offset) {
    if (id.startsWith('deezer:playlist:')) return plural('tracks', await page(`playlist/${lastNumber(id)}/tracks`, songOf, offset, { signal }));
    // The album itself brings its songs, all of them and in their order.
    const album = await askDeezer('album/' + lastNumber(id), { signal });
    return { tracks: all((album?.tracks?.data ?? []).map(entry => songOf(entry, album))), nextOffset: null };
  },
  async getCollection(id, signal) {
    return id.startsWith('deezer:playlist:') ? playlistOf(await askDeezer('playlist/' + lastNumber(id), { signal })) : albumOf(await askDeezer('album/' + lastNumber(id), { signal }));
  },
  getArtist: async (id, signal) => artistOf(await askDeezer('artist/' + lastNumber(id), { signal })),
  artistTopTracks: async (id, signal, offset) => plural('tracks', await page(`artist/${lastNumber(id)}/top`, songOf, offset, { signal })),
  async artistAlbums(id, signal, offset) {
    const { name } = await askDeezer('artist/' + lastNumber(id), { signal });
    return plural('collections', await page(`artist/${lastNumber(id)}/albums`, entry => albumOf(entry, { id: Number(lastNumber(id)), name }), offset, { signal }));
  },
  relatedArtists: async (id, signal, offset) => plural('creators', await page(`artist/${lastNumber(id)}/related`, artistOf, offset, { signal })),
  getTrack: async (id, signal) => songOf(await askDeezer('track/' + lastNumber(id), { signal })),
  /** A few at a time. With `all`, the ones that have not been answered are pending. */
  async getTracks(ids, signal, { all: every = false } = {}) {
    const songs = ids.filter(id => songIds.test(id));
    const found = await Promise.allSettled(songs.slice(0, 12).map(id => deezerProvider.getTrack(id, signal)));
    return songs.flatMap((id, index) => {
      const result = found[index];
      if (result?.status === 'fulfilled') return result.value ? [result.value] : [];
      return every ? [remotePlaceholder(id, true)] : [];
    });
  },
  async resolvePlayback(track, signal) {
    const excerpt = await deezerExcerpt(track, { signal });
    if (!excerpt) throw Object.assign(new Error('Esta canción no se puede escuchar ahora.'), { name: 'PlaybackUnavailableError' });
    return excerpt;
  },
});
