import { remoteCatalogId } from '../catalog/remoteCatalog.js';
import { ownerName, plainAbout, plainTitle } from '../catalog/unbranded.js';
import { isSwipeAction } from './swipeActions.js';
import { addListeningDay, normalizeListeningDays, rankedArtists } from './listeningStats.js';
import { cleanYouTubeCredit } from '../services/youtubeCredit.js';
import { normalizeFolders } from './playlistFolders.js';
import { withCover } from './playlistPictures.js';
import { isPlaylistSort } from './playlistView.js';
import { keepCover } from './videoThumbnails.js';

/**
 * A catalog entry may have only an ID before the provider resolves it.
 * @typedef {object} FolioTrack
 * @property {string} id
 * @property {string} [title]
 * @property {string} [artist]
 * @property {string} [genre]
 * @property {string} [album]
 * @property {string} [albumId]
 * @property {string[]} [contributors]
 * @property {number} [duration]
 * @property {string} [releaseDate]
 * @property {number} [releaseYear]
 * @property {number} [year]
 * @property {string} [isrc]
 * @property {string} [musicBrainzId]
 * @property {string} [mbid]
 * @property {string} [artistId]
 * @property {string} [releaseGroupId]
 * @property {string} [kind]
 * @property {string} [primaryArtist]
 * @property {string[]} [genres]
 * @property {string[]} [isrcs]
 * @property {boolean} [live]
 * @property {string} [provider]
 * @property {string} [providerId]
 * @property {string} [externalId]
 * @property {string} [creatorId]
 * @property {string} [creatorHandle]
 * @property {boolean} [creatorVerified]
 * @property {string} [creatorArtworkUrl]
 * @property {string[]} [creatorArtworkUrls]
 * @property {string} [availability]
 * @property {boolean} [isPlayable]
 * @property {number} [playCount]
 * @property {number} [favoriteCount]
 * @property {number | {uri?: string, assetId?: number}} [source]
 * @property {string} [filename]
 * @property {string} [creditUrl]
 * @property {string} [copyright]
 * @property {string} [license]
 * @property {string} [licenseUrl]
 * @property {string} [streamFormatLabel]
 * @property {string} [audiusUrl]
 * @property {string} [artworkUrl]
 * @property {string[]} [artworkUrls]
 * @property {string} [thumbnailUrl]
 * @property {string[]} [thumbnailUrls]
 * @property {string[]} [artworkLargeUrls]
 * @property {string} [color]
 * @property {string} [ink]
 * @property {boolean} [queued] put in the queue by hand
 * @property {boolean} [recommended] a recommendation in the queue
 * @property {boolean} [blended] a recommendation mixed among the listener's songs (aleatorio inteligente)
 * @property {boolean} [wave] a song of "Tu onda", in the queue
 */
/** @typedef {{id: string, title?: string, kind?: string, artist?: string, artistId?: string, mbid?: string}} SavedAlbum */
/** @typedef {{id: string, name?: string, handle?: string, artworkUrl?: string, mbid?: string}} ArtistProfile */
/** @typedef {{seconds: number, plays: number, completed: number, skipped: number}} ListeningTotals */
/** @typedef {'start' | 'listen' | 'complete' | 'skip'} EventType */
/** @typedef {ListeningTotals & {track: FolioTrack, lastPlayedAt: number, lastActivityAt: number, position: number, lastEventType?: EventType, lastEventId: string}} HistoryEntry */
/** @typedef {{type: string, track: FolioTrack, at?: number, position?: number, seconds?: number, listenedSeconds?: number, id?: string, eventId?: string, private?: boolean}} ListeningEvent */
/**
 * @typedef {{theme: string, autoplay: boolean, radio: boolean, historyEnabled: boolean, audioQuality: 'best' | 'light',
 *   cellularQuality: 'best' | 'light', dataSaver: boolean, haptics: boolean, ambientPlayer: boolean, hideUnplayable: boolean, restoreSession: boolean,
 *   reduceMotion: boolean, libraryView: 'grid' | 'list', librarySort: 'recent' | 'alpha' | 'plays', librarySections: string[], privateUntil: number,
 *   normalizeVolume: boolean, crossfade: number, pinned: string[], swipeRight: string, swipeLeft: string,
 *   welcomed: boolean, lastBackupAt: number, volume: number, playerVolume: boolean, highContrast: boolean, reduceTransparency: boolean,
 *   largeLyrics: boolean, bigControls: boolean, longNotices: boolean, announceSongs: boolean, wave: import('./wave.js').WaveKind,
 *   livingCovers: boolean, deskPanel: 'queue' | 'lyrics' | 'off', tastes: string[], nightstand: boolean, nightCover: boolean, nightTheme: string, emptyIsland: boolean,
 *   officialPlayer: boolean}} Preferences
 */
/** @typedef {{name: string, photo?: string}} Profile */
/** @typedef {{id: string, title: string, ids: string[], description?: string, cover?: string, scene?: string, letters?: string, sort?: string, source?: string}} Playlist */
/** @typedef {{id: string, filename: string, title?: string, artist?: string, album?: string, duration?: number, metadataRead?: boolean, coverFormat?: string}} ImportedTrack */
/** @typedef {import('./playlistFolders.js').PlaylistFolder} PlaylistFolder */
/** @typedef {{saved: string[], lists: Playlist[], folders: PlaylistFolder[], imports: ImportedTrack[], onlineTracks: FolioTrack[], savedAlbums: SavedAlbum[], followedArtists: ArtistProfile[], searchHistory: string[], history: HistoryEntry[], hidden: string[], totals: ListeningTotals, listeningDays: Record<string,{seconds:number,plays:number}>, preferences: Preferences, profile: Profile}} Library */
/** @typedef {{getItem: (key: string) => string | null | Promise<string | null>, setItem: (key: string, value: string) => void | Promise<void>}} LibraryStorage */

export const libraryStorageKey = 'folio-library-v1';

const mbid = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
const mbRecording = new RegExp('^musicbrainz:recording:' + mbid + '$', 'i');
const mbArtist = new RegExp('^musicbrainz:artist:' + mbid + '$', 'i');
const mbAlbum = new RegExp('^musicbrainz:release-group:' + mbid + '$', 'i');
/** @param {unknown} id */
export const isLibraryRecording = id => typeof id === 'string' && (Boolean(remoteCatalogId(id)) || mbRecording.test(id));
/** @type {string[]} */
export const librarySectionIds = ['Playlists', 'Canciones', 'Álbumes', 'Artistas', 'Archivos'];
const sectionSet = new Set(librarySectionIds);
const searchLimit = 16;
const themes = new Set(['system', 'light', 'dark', 'amoled', 'silver']);
/** The dark themes: the one that follows the system goes to one of them at night. */
export const nightThemes = ['dark', 'amoled', 'silver'];
/** @type {WeakMap<LibraryStorage, Promise<void>>} */
const writesByStorage = new WeakMap();
/** @type {Readonly<Record<string, EventType>>} */
const eventTypes = {
  start: 'start', listen: 'listen', progress: 'listen',
  complete: 'complete', completed: 'complete', skip: 'skip', skipped: 'skip',
};
/** @type {ListeningTotals} */
const emptyTotals = Object.freeze({ seconds: 0, plays: 0, completed: 0, skipped: 0 });
const totalKeys = /** @type {const} */ (['seconds', 'plays', 'completed', 'skipped']);

/** @type {Library} */
export const initialLibrary = Object.freeze({
  saved: [], lists: [], folders: [], imports: [], onlineTracks: [],
  savedAlbums: [], followedArtists: [], searchHistory: [], history: [], hidden: [],
  totals: emptyTotals, listeningDays: {},
  preferences: Object.freeze({
    theme: 'system', autoplay: false, radio: true, historyEnabled: true, audioQuality: 'best',
    cellularQuality: 'best', dataSaver: false, haptics: true, ambientPlayer: true, hideUnplayable: false, restoreSession: true,
    reduceMotion: false, libraryView: 'grid', librarySort: 'recent', librarySections: librarySectionIds, privateUntil: 0,
    normalizeVolume: true, crossfade: 0, pinned: [], swipeRight: 'queue', swipeLeft: 'favorite',
    welcomed: false, lastBackupAt: 0, volume: 1, playerVolume: true, highContrast: false, reduceTransparency: false,
    largeLyrics: false, bigControls: false, longNotices: false, announceSongs: false, wave: 'mixed',
    livingCovers: true, deskPanel: 'queue', tastes: [], nightstand: true, nightCover: true, nightTheme: 'dark',
    emptyIsland: false, officialPlayer: false,
  }),
  profile: Object.freeze({ name: '' }),
});

/** @template T @param {T[] | null | undefined} value @returns {T[]} */
const array = value => Array.isArray(value) ? value : [];
/** @param {unknown} value */
const nonnegative = value => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
/** @param {unknown} value */
const count = value => Math.floor(nonnegative(value));
/** @param {unknown} value */
const label = (value, limit = 240) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
/** @param {unknown} value @returns {string[]} */
const textList = (value, limit = 8) => Array.isArray(value)
  ? value.filter(item => typeof item === 'string').slice(0, limit) : [];
/** @param {unknown} value */
const eventType = value => typeof value === 'string' && Object.hasOwn(eventTypes, value) ? eventTypes[value] : undefined;
/** @param {unknown} id */
const isAudiusId = id => typeof id === 'string' && /^[a-z0-9]{1,64}$/i.test(id);
/** YouTube Music albums (MPRE…) and playlists (VL…) save to the library; its artists (UC…) can be followed. */
/** @param {unknown} id */
export const isYouTubeCollectionId = id => typeof id === 'string' && /^(?:MPRE[\w-]{5,}|VL[\w-]{10,})$/.test(id);
/** @param {unknown} id */
export const isYouTubeArtistId = id => typeof id === 'string' && /^UC[\w-]{10,}$/.test(id);
/** @param {unknown} id */
const savableAlbum = id => isAudiusId(id) || mbAlbum.test(String(id)) || isYouTubeCollectionId(id);
/** @param {unknown} id */
const followableArtist = id => isAudiusId(id) || mbArtist.test(String(id)) || isYouTubeArtistId(id);
/** @param {{id: string}} entry */
const providerReference = entry => ({ id: entry.id });
// What the pages write of an album or an artist, and the addresses of their pictures.
const textDetails = ['title', 'name', 'artist', 'artistId', 'handle', 'kind', 'mbid', 'artworkUrl', 'thumbnailUrl'];
const listDetails = ['artworkUrls', 'artworkLargeUrls', 'thumbnailUrls', 'genres'];

/**
 * An album or an artist of a backup, or of another device, without the details that are not what they should be: one that is
 * drawn as it came, and is not a text, stops the whole app each time it opens.
 * @template {{id: string}} T @param {T} entry @returns {T}
 */
function soundDetails(entry) {
  const given = /** @type {Record<string, unknown>} */ (entry);
  const wrong = new Set([
    ...textDetails.filter(key => given[key] != null && typeof given[key] !== 'string'),
    ...listDetails.filter(key => given[key] != null && !(Array.isArray(given[key]) && given[key].every(item => typeof item === 'string'))),
  ]);
  return wrong.size ? /** @type {T} */ (Object.fromEntries(Object.entries(given).filter(([key]) => !wrong.has(key)))) : entry;
}
/**
 * A playlist of the catalogue saved with what a service wrote of itself in it, as they were before the catalogue was one for the listener.
 * @template {{id: string}} T @param {T} entry @returns {T}
 */
function plainPlaylist(entry) {
  const { kind, title, artist, description } = /** @type {Record<string, any>} */ (entry);
  if (kind !== 'playlist') return entry;
  const plain = { title: plainTitle(title), artist: ownerName(artist), description: plainAbout(description) };
  return plain.title === title && plain.artist === artist && plain.description === description ? entry : { ...entry, ...plain };
}
/** @param {{id: string}} entry */
const savedAlbumReference = entry => ({ id: entry.id, kind: 'album' });

/** @param {FolioTrack} track */
function metadata(track) {
  return {
    id: track.id,
    title: label(track.title),
    // YouTube Music credits saved before rows were split into columns can carry play counts and the album.
    artist: label(track.providerId === 'youtube' ? cleanYouTubeCredit(track.artist) : track.artist),
    genre: label(track.genre),
    album: label(track.album),
    albumId: label(track.albumId, 64) || undefined,
    contributors: textList(track.contributors, 12),
    duration: nonnegative(track.duration) || undefined,
    releaseDate: label(track.releaseDate, 48) || undefined,
    releaseYear: Number.isInteger(track.releaseYear ?? track.year) ? track.releaseYear ?? track.year : undefined,
    isrc: label(track.isrc, 32) || undefined,
    musicBrainzId: label(track.musicBrainzId ?? track.mbid, 64) || undefined,
    mbid: label(track.mbid, 64) || undefined,
    artistId: label(track.artistId, 64) || undefined,
    releaseGroupId: label(track.releaseGroupId, 64) || undefined,
    kind: label(track.kind, 32) || undefined,
    primaryArtist: label(track.primaryArtist) || undefined,
    genres: textList(track.genres),
    isrcs: textList(track.isrcs),
    live: track.live || undefined,
    availability: label(track.availability, 32) || undefined,
    isPlayable: track.isPlayable,
    provider: label(track.provider, 32) || undefined,
    providerId: label(track.providerId, 96) || undefined,
    externalId: label(track.externalId, 96) || undefined,
    creatorId: label(track.creatorId, 96) || undefined,
    creatorHandle: label(track.creatorHandle, 100) || undefined,
    creatorVerified: Boolean(track.creatorVerified),
  };
}

/** @param {FolioTrack | null | undefined} track @returns {FolioTrack | null} */
export function trackSnapshot(track) {
  if (!track || typeof track.id !== 'string' || !track.id) return null;
  if (!label(track.title)) return isLibraryRecording(track.id) ? providerReference(track) : null;

  // Keep only stable playback references here. Resolved requests can carry temporary credentials.
  const uri = typeof track.source === 'object' ? track.source?.uri : undefined;
  const audiusId = /^audius:([A-Za-z0-9]+)$/.exec(track.id)?.[1];
  let source;
  if (audiusId) source = { uri: `https://api.audius.co/v1/tracks/${audiusId}/stream?app_name=FolioFM` };
  else if (typeof track.source === 'number' && Number.isFinite(track.source)) source = track.source;
  else if (typeof uri === 'string' && /^(?:file|content):/.test(uri)) source = { uri };

  return {
    ...metadata(track),
    source,
    filename: label(track.filename, 260) || undefined,
    creditUrl: label(track.creditUrl, 512) || undefined,
    copyright: label(track.copyright, 640) || undefined,
    license: label(track.license, 96) || undefined,
    licenseUrl: label(track.licenseUrl, 256) || undefined,
    streamFormatLabel: label(track.streamFormatLabel, 96) || undefined,
    audiusUrl: label(track.audiusUrl, 512) || undefined,
    artworkUrl: label(track.artworkUrl, 512) || undefined,
    artworkUrls: textList(track.artworkUrls),
    artworkLargeUrls: textList(track.artworkLargeUrls),
    thumbnailUrl: label(track.thumbnailUrl, 512) || undefined,
    thumbnailUrls: textList(track.thumbnailUrls),
    color: label(track.color, 24) || '#A4BCB1',
    ink: label(track.ink, 24) || '#203E39',
  };
}

/** @param {HistoryEntry[] | undefined} entries @returns {HistoryEntry[]} */
function normalizeHistory(entries, keepMetadata = false) {
  const seen = new Set();
  const history = [];
  for (const entry of array(entries)) {
    const track = trackSnapshot(entry?.track);
    if (!track || seen.has(track.id)) continue;
    seen.add(track.id);
    history.push({
      track: !keepMetadata && remoteCatalogId(track.id) ? providerReference(track) : track,
      lastPlayedAt: nonnegative(entry.lastPlayedAt), lastActivityAt: nonnegative(entry.lastActivityAt ?? entry.lastPlayedAt),
      position: nonnegative(entry.position),
      seconds: nonnegative(entry.seconds), plays: count(entry.plays), completed: count(entry.completed),
      skipped: count(entry.skipped), lastEventType: eventType(entry.lastEventType),
      lastEventId: label(entry.lastEventId, 120),
    });
  }
  return history;
}

/** @param {Library} library @param {Partial<Preferences>} [patch] */
export function updatePreferences(library, patch = {}) {
  const preferences = { ...initialLibrary.preferences, ...library.preferences };
  /** @type {Preferences} */
  const next = {
    theme: patch.theme && themes.has(patch.theme) ? patch.theme : preferences.theme,
    nightTheme: patch.nightTheme && nightThemes.includes(patch.nightTheme) ? patch.nightTheme : preferences.nightTheme,
    autoplay: typeof patch.autoplay === 'boolean' ? patch.autoplay : preferences.autoplay,
    radio: typeof patch.radio === 'boolean' ? patch.radio : preferences.radio,
    historyEnabled: typeof patch.historyEnabled === 'boolean' ? patch.historyEnabled : preferences.historyEnabled,
    // Older versions kept other words here ('lossless', 'standard') that changed nothing in what was heard: they are the best one.
    audioQuality: patch.audioQuality === 'light' || patch.audioQuality === 'best' ? patch.audioQuality : preferences.audioQuality,
    cellularQuality: patch.cellularQuality === 'light' || patch.cellularQuality === 'best' ? patch.cellularQuality : preferences.cellularQuality,
    dataSaver: typeof patch.dataSaver === 'boolean' ? patch.dataSaver : preferences.dataSaver,
    haptics: typeof patch.haptics === 'boolean' ? patch.haptics : preferences.haptics,
    ambientPlayer: typeof patch.ambientPlayer === 'boolean' ? patch.ambientPlayer : preferences.ambientPlayer,
    hideUnplayable: typeof patch.hideUnplayable === 'boolean' ? patch.hideUnplayable : preferences.hideUnplayable,
    restoreSession: typeof patch.restoreSession === 'boolean' ? patch.restoreSession : preferences.restoreSession,
    librarySections: Array.isArray(patch.librarySections) ? validSections(patch.librarySections, preferences.librarySections) : preferences.librarySections,
    privateUntil: typeof patch.privateUntil === 'number' && Number.isFinite(patch.privateUntil) ? Math.max(0, patch.privateUntil) : preferences.privateUntil,
    reduceMotion: typeof patch.reduceMotion === 'boolean' ? patch.reduceMotion : preferences.reduceMotion,
    libraryView: patch.libraryView === 'grid' || patch.libraryView === 'list' ? patch.libraryView : preferences.libraryView,
    librarySort: patch.librarySort === 'recent' || patch.librarySort === 'alpha' || patch.librarySort === 'plays' ? patch.librarySort : preferences.librarySort,
    normalizeVolume: typeof patch.normalizeVolume === 'boolean' ? patch.normalizeVolume : preferences.normalizeVolume,
    // Seconds of overlap between songs: off or 1 to 12, as Spotify's crossfade.
    crossfade: typeof patch.crossfade === 'number' && Number.isFinite(patch.crossfade) ? Math.max(0, Math.min(12, Math.round(patch.crossfade))) : preferences.crossfade,
    // Library items kept at the top of their section, newest pin first.
    pinned: Array.isArray(patch.pinned) ? patch.pinned.filter(id => typeof id === 'string').slice(0, 50) : preferences.pinned,
    // What dragging a song to each side does (swipeActions.js).
    swipeRight: isSwipeAction(patch.swipeRight) ? /** @type {string} */ (patch.swipeRight) : preferences.swipeRight,
    swipeLeft: isSwipeAction(patch.swipeLeft) ? /** @type {string} */ (patch.swipeLeft) : preferences.swipeLeft,
    // The welcome was seen or skipped; and when the library was last saved to a file.
    welcomed: typeof patch.welcomed === 'boolean' ? patch.welcomed : preferences.welcomed,
    lastBackupAt: typeof patch.lastBackupAt === 'number' && Number.isFinite(patch.lastBackupAt) ? Math.max(0, patch.lastBackupAt) : preferences.lastBackupAt,
    // The level of the app over the one of the phone, and whether the player has a slider for it.
    volume: typeof patch.volume === 'number' && Number.isFinite(patch.volume) ? Math.max(0, Math.min(1, patch.volume)) : preferences.volume,
    playerVolume: typeof patch.playerVolume === 'boolean' ? patch.playerVolume : preferences.playerVolume,
    // Ajustes › Accesibilidad: what the system also says applies as well.
    highContrast: typeof patch.highContrast === 'boolean' ? patch.highContrast : preferences.highContrast,
    reduceTransparency: typeof patch.reduceTransparency === 'boolean' ? patch.reduceTransparency : preferences.reduceTransparency,
    largeLyrics: typeof patch.largeLyrics === 'boolean' ? patch.largeLyrics : preferences.largeLyrics,
    bigControls: typeof patch.bigControls === 'boolean' ? patch.bigControls : preferences.bigControls,
    longNotices: typeof patch.longNotices === 'boolean' ? patch.longNotices : preferences.longNotices,
    announceSongs: typeof patch.announceSongs === 'boolean' ? patch.announceSongs : preferences.announceSongs,
    // How much of "Tu onda" is new (wave.js).
    wave: patch.wave === 'mixed' || patch.wave === 'known' || patch.wave === 'new' ? patch.wave : preferences.wave,
    // Whether the covers move, and what the panel beside the page shows on a computer (DeskPanel).
    livingCovers: typeof patch.livingCovers === 'boolean' ? patch.livingCovers : preferences.livingCovers,
    deskPanel: patch.deskPanel === 'queue' || patch.deskPanel === 'lyrics' || patch.deskPanel === 'off' ? patch.deskPanel : preferences.deskPanel,
    // Whether Modo coche y mesilla opens by itself when the phone lies charging (useNightstand), and whether there is more than the clock in it.
    nightstand: typeof patch.nightstand === 'boolean' ? patch.nightstand : preferences.nightstand,
    nightCover: typeof patch.nightCover === 'boolean' ? patch.nightCover : preferences.nightCover,
    // Whether the app keeps the song out of the Dynamic Island by hand while it is open (dynamicIsland.js).
    emptyIsland: typeof patch.emptyIsland === 'boolean' ? patch.emptyIsland : preferences.emptyIsland,
    // Whether the songs of YouTube sound only in its own player, in sight (youtubeAudio.js).
    officialPlayer: typeof patch.officialPlayer === 'boolean' ? patch.officialPlayer : preferences.officialPlayer,
    // The artists picked in the welcome whose page is still to be found: then they are followed (followTastes).
    tastes: Array.isArray(patch.tastes) ? tasteNames(patch.tastes) : preferences.tastes,
  };
  const keys = /** @type {(keyof Preferences)[]} */ (Object.keys(next));
  return keys.every(key => next[key] === library.preferences[key]) ? library : { ...library, preferences: next };
}

/** @param {unknown[]} value @returns {string[]} */
function tasteNames(value) {
  const names = value.map(name => label(name, 100)).filter(Boolean);
  return names.filter((name, index) => names.findIndex(other => other.toLowerCase() === name.toLowerCase()) === index).slice(0, 60);
}

const coverFilename = /^[A-Za-z0-9_-]{1,80}\.(?:jpg|jpeg|png|webp|heic)$/i;

/** Keep known library sections in their canonical order; at least one must stay visible. */
/** @param {unknown[]} value @param {string[]} fallback */
function validSections(value, fallback) {
  // "Canciones" took the place of "Favoritos" and "Historial": a library that showed either shows every song instead.
  const chosen = new Set(value.map(item => (item === 'Historial' || item === 'Favoritos' ? 'Canciones' : item)).filter(item => typeof item === 'string' && sectionSet.has(item)));
  if (!chosen.size) return fallback;
  const ordered = librarySectionIds.filter(id => chosen.has(id));
  return ordered.length === fallback.length && ordered.every((id, index) => id === fallback[index]) ? fallback : ordered;
}

/** Keep only the playlist fields Ondarco understands, so a damaged entry cannot inject arbitrary data. */
/** @param {any} list @returns {Playlist} */
function normalizePlaylist(list) {
  /** @type {Playlist} */
  const playlist = { id: list.id, title: label(list.title, 60) || 'Playlist', ids: textList(list.ids, Infinity) };
  const description = label(list.description, 300);
  if (description) playlist.description = description;
  if (typeof list.cover === 'string' && coverFilename.test(list.cover)) playlist.cover = list.cover;
  // The cover without its words, when it was designed in the app (playlistPictures.js).
  if (playlist.cover && typeof list.scene === 'string' && coverFilename.test(list.scene)) playlist.scene = list.scene;
  // The type face its name is written in, when it was chosen (theme/playlistLetters.js).
  if (typeof list.letters === 'string' && /^[A-Za-z0-9]{2,40}$/.test(list.letters)) playlist.letters = list.letters;
  if (isPlaylistSort(list.sort)) playlist.sort = list.sort;
  // Where an imported playlist came from, to bring its new songs (playlistUpdate.js).
  const source = label(list.source, 300);
  if (source) playlist.source = source;
  return playlist;
}

/** @param {Library} library @param {Partial<Profile>} [patch] */
export function updateProfile(library, patch = {}) {
  let profile = library.profile;
  if (typeof patch.name === 'string') {
    const name = label(patch.name, 60);
    if (name !== profile.name) profile = { ...profile, name };
  }
  if (patch.photo === null && profile.photo) {
    const { photo: _photo, ...rest } = profile;
    profile = rest;
  } else if (typeof patch.photo === 'string' && coverFilename.test(patch.photo) && patch.photo !== profile.photo) {
    profile = { ...profile, photo: patch.photo };
  }
  return profile === library.profile ? library : { ...library, profile };
}

/** Whether a private session is active: nothing is added to history, statistics or recommendations. */
/** @param {Library} library @param {number} [now] */
export function isPrivateSession(library, now = Date.now()) {
  return (library.preferences.privateUntil ?? 0) > now;
}

/** @param {Library} library @param {number} hours Zero ends the session. @param {number} [now] */
export function setPrivateSession(library, hours, now = Date.now()) {
  return updatePreferences(library, { privateUntil: hours > 0 ? now + hours * 3_600_000 : 0 });
}

/** Hide a recording from mixes and recommendations, or show it again. */
/** @param {Library} library @param {string} id */
export function toggleHiddenTrack(library, id) {
  if (typeof id !== 'string' || !id) return library;
  const hidden = library.hidden.includes(id) ? library.hidden.filter(item => item !== id) : [id, ...library.hidden].slice(0, 500);
  return { ...library, hidden };
}

/** @param {Library} library @param {string} id */
export function removeHistoryEntry(library, id) {
  const history = library.history.filter(entry => entry.track.id !== id);
  return history.length === library.history.length ? library : { ...library, history };
}

/** @param {string | Partial<Library> | null | undefined} raw @returns {Library} */
export function normalizeLibrary(raw, keepMetadata = false) {
  if (raw == null) return initialLibrary;
  /** @type {Partial<Library>} */
  const stored = typeof raw === 'string' ? JSON.parse(raw) : raw;
  // The previous releases always wrote these two arrays. Preserve corrupt storage for recovery.
  if (!stored || !Array.isArray(stored.saved) || !Array.isArray(stored.lists)) throw new Error('Invalid collection');
  const history = normalizeHistory(stored.history, keepMetadata);
  const totals = { ...emptyTotals };
  for (const key of totalKeys) {
    totals[key] = Math.max(nonnegative(stored.totals?.[key]), history.reduce((total, entry) => total + entry[key], 0));
  }
  /** @type {Library} */
  const normalized = {
    ...initialLibrary,
    saved: textList(stored.saved, Infinity),
    lists: stored.lists.filter(list => typeof list?.id === 'string' && typeof list.title === 'string').map(normalizePlaylist),
    imports: array(stored.imports).filter(item => typeof item?.id === 'string' && typeof item.filename === 'string'),
    onlineTracks: array(stored.onlineTracks).filter(entry => isLibraryRecording(entry?.id))
      .map(entry => keepMetadata ? trackSnapshot(entry) ?? providerReference(entry) : providerReference(entry)),
    savedAlbums: array(stored.savedAlbums).filter(entry => savableAlbum(entry?.id))
      .map(entry => keepMetadata ? plainPlaylist(soundDetails(entry)) : savedAlbumReference(entry)),
    followedArtists: array(stored.followedArtists).filter(entry => followableArtist(entry?.id))
      .map(entry => keepMetadata ? soundDetails(entry) : providerReference(entry)),
    searchHistory: textList(stored.searchHistory, searchLimit).map(query => label(query, 160)).filter(Boolean),
    hidden: textList(stored.hidden, 500),
    history, totals, listeningDays: normalizeListeningDays(stored.listeningDays), preferences: initialLibrary.preferences, profile: initialLibrary.profile,
  };
  normalized.folders = normalizeFolders(stored.folders, normalized.lists.map(list => list.id));
  const savedOnlineTracks = new Set([...normalized.saved, ...normalized.lists.flatMap(list => list.ids)].filter(isLibraryRecording));
  for (const track of normalized.onlineTracks) savedOnlineTracks.delete(track.id);
  normalized.onlineTracks.push(...Array.from(savedOnlineTracks, id => ({ id })));
  return updateProfile(updatePreferences(normalized, stored.preferences ?? {}), stored.profile ?? {});
}

/** @template T, U @param {T[]} entries @param {Map<string, U>} details @param {(entry: T, details: Map<string, U>) => T} enrich */
function mergeById(entries, details, enrich) {
  if (!details.size) return entries;
  let changed = false;
  const next = entries.map(entry => {
    const updated = enrich(entry, details);
    changed ||= updated !== entry;
    return updated;
  });
  return changed ? next : entries;
}

/** @param {Library} library @param {{tracks?: FolioTrack[], artists?: ArtistProfile[], collections?: SavedAlbum[]}} [details] */
export function hydrateLibrary(library, { tracks, artists, collections } = {}) {
  const trackDetails = new Map(array(tracks).filter(track => {
    const provider = remoteCatalogId(track?.id);
    return provider && provider !== 'retired' && (track.availability === 'public' || track.availability === 'live') && label(track.title);
  }).map(track => [track.id, track]));
  const artistDetails = new Map(array(artists).filter(artist => isAudiusId(artist?.id)
    && label(artist.name)).map(artist => [artist.id, artist]));
  const albumDetails = new Map(array(collections).filter(album => isAudiusId(album?.id)
    && album.kind === 'album' && label(album.title)).map(album => [album.id, album]));
  /** @template {{id: string}} T @param {T} entry @param {Map<string, T>} details */
  const resolve = (entry, details) => details.get(entry.id) ?? entry;
  const played = new Map(library.history.map(entry => [entry.track.id, entry.track]));
  const onlineTracks = mergeById(library.onlineTracks, trackDetails, (entry, details) =>
    keepCover(keepCover(resolve(entry, details), entry), played.get(entry.id)));
  const followedArtists = mergeById(library.followedArtists, artistDetails, resolve);
  const savedAlbums = mergeById(library.savedAlbums, albumDetails, resolve);
  const history = mergeById(library.history, trackDetails, (entry, details) => {
    const track = details.get(entry.track.id);
    return track && !entry.track.title ? { ...entry, track } : entry;
  });
  return onlineTracks === library.onlineTracks && followedArtists === library.followedArtists
    && savedAlbums === library.savedAlbums && history === library.history
    ? library : { ...library, onlineTracks, followedArtists, savedAlbums, history };
}

/** @param {LibraryStorage} storage */
export async function loadLibrary(storage) {
  await writesByStorage.get(storage);
  return normalizeLibrary(await storage.getItem(libraryStorageKey));
}

/** @param {LibraryStorage} storage @param {Library} library */
export function saveLibrary(storage, library) {
  const snapshot = JSON.stringify({
    ...library,
    onlineTracks: library.onlineTracks.map(providerReference),
    savedAlbums: library.savedAlbums.map(savedAlbumReference),
    followedArtists: library.followedArtists.map(providerReference),
    history: library.history.map(entry => remoteCatalogId(entry.track.id)
      ? { ...entry, track: providerReference(entry.track) } : entry),
  });
  const previous = writesByStorage.get(storage) ?? Promise.resolve();
  const write = previous.then(() => storage.setItem(libraryStorageKey, snapshot));
  // A failed write is observable by its caller and does not prevent later saves.
  writesByStorage.set(storage, write.catch(() => {}));
  return write;
}

/** @template {{id: string}} T @param {T[]} entries @param {T} item */
function toggleEntry(entries, item) {
  return entries.some(entry => entry.id === item.id)
    ? entries.filter(entry => entry.id !== item.id) : [item, ...entries];
}

/** @param {Library} library @param {SavedAlbum | null | undefined} album */
export function toggleSavedAlbum(library, album) {
  if (!album || !savableAlbum(album.id)) return library;
  return { ...library, savedAlbums: toggleEntry(library.savedAlbums, album) };
}

/** @param {Library} library @param {ArtistProfile | null | undefined} artist */
export function toggleFollowedArtist(library, artist) {
  if (!artist || !followableArtist(artist.id)) return library;
  return { ...library, followedArtists: toggleEntry(library.followedArtists, artist) };
}

/**
 * The artists picked in the welcome that were looked for: they are followed from now on, and one that nobody has is let go.
 * @param {Library} library @param {{ name: string, artist: ArtistProfile | null }[]} found
 */
export function followTastes(library, found) {
  const looked = new Set(found.map(({ name }) => name));
  const followed = new Set(library.followedArtists.map(({ id }) => id));
  /** @type {ArtistProfile[]} */
  const added = [];
  for (const { artist } of found) {
    if (!artist || followed.has(artist.id) || !followableArtist(artist.id)) continue;
    followed.add(artist.id);
    added.push(artist);
  }
  const next = updatePreferences(library, { tastes: library.preferences.tastes.filter(name => !looked.has(name)) });
  return added.length ? { ...next, followedArtists: [...added, ...next.followedArtists] } : next;
}

/** @param {Library} library @param {string} query */
export function recordSearch(library, query) {
  if (!library.preferences.historyEnabled || isPrivateSession(library)) return library;
  const term = label(query, 160);
  if (!term) return library;
  const key = term.toLowerCase();
  if (library.searchHistory[0]?.toLowerCase() === key) return library;
  return {
    ...library,
    searchHistory: [term, ...library.searchHistory.filter(value => value.toLowerCase() !== key)].slice(0, searchLimit),
  };
}

/** @param {Library} library @param {string} query */
export function forgetSearch(library, query) {
  const searchHistory = library.searchHistory.filter(value => value !== query);
  return searchHistory.length === library.searchHistory.length ? library : { ...library, searchHistory };
}

/** @param {Library} library */
export function clearSearchHistory(library) {
  return library.searchHistory.length ? { ...library, searchHistory: [] } : library;
}

/** @param {Library} library @param {string} query */
export function searchSuggestions(library, query, limit = 6) {
  const term = label(query, 160).toLowerCase();
  return library.searchHistory.filter(value => {
    const key = value.toLowerCase();
    return key !== term && key.includes(term);
  }).slice(0, limit);
}

/** @param {Library} library @param {ListeningEvent | null | undefined} event */
export function recordListening(library, event) {
  if (!library.preferences.historyEnabled || !event) return library;
  // Whether it was private is known when it is heard: by the time it is written down, the session may have begun or ended.
  if (event.private ?? isPrivateSession(library, typeof event.at === 'number' && Number.isFinite(event.at) ? event.at : Date.now())) return library;
  const type = eventType(event.type);
  const track = trackSnapshot(event.track);
  if (!type || !track?.title) return library;

  const previous = library.history.find(entry => entry.track.id === track.id);
  const eventId = label(event.id ?? event.eventId, 120);
  if (eventId && eventId === previous?.lastEventId) return library;

  const at = Number.isFinite(event.at) ? nonnegative(event.at) : Date.now();
  const position = Number.isFinite(event.position) ? nonnegative(event.position) : previous?.position ?? 0;
  const seconds = nonnegative(event.seconds ?? event.listenedSeconds);
  const played = type === 'start' || type === 'complete' || seconds > 0;
  const radio = remoteCatalogId(track.id) === 'radio';
  const delta = {
    seconds, plays: Number(type === 'start' && !radio), completed: Number(type === 'complete'), skipped: Number(type === 'skip'),
  };
  const totals = { ...library.totals };
  const entryTotals = { ...emptyTotals };
  for (const key of totalKeys) {
    totals[key] += delta[key];
    entryTotals[key] = (previous?.[key] ?? 0) + delta[key];
  }
  const entry = {
    track: keepCover(track, previous?.track), position, lastPlayedAt: Math.max(previous?.lastPlayedAt ?? 0, played ? at : 0),
    lastActivityAt: Math.max(previous?.lastActivityAt ?? 0, at),
    ...entryTotals,
    lastEventType: type, lastEventId: eventId,
  };
  const history = [entry, ...library.history.filter(item => item.track.id !== track.id)];
  const listeningDays = addListeningDay(library.listeningDays, at, delta, radio);
  return { ...library, totals, history, listeningDays };
}

/** @param {Library} library */
export function listeningSummary(library) {
  const played = library.history.filter(entry => entry.lastPlayedAt > 0 && entry.track.title);
  // A radio station is neither a song nor an artist: it counts towards listening time and recents only.
  const music = played.filter(entry => remoteCatalogId(entry.track.id) !== 'radio');
  return {
    ...library.totals,
    topTracks: [...music].sort((a, b) => b.seconds - a.seconds || b.plays - a.plays || b.lastPlayedAt - a.lastPlayedAt),
    topArtists: rankedArtists(music),
    recent: [...played].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt),
    continueListening: [...played].filter(entry => entry.lastEventType !== 'complete' && entry.position >= 5
      && (!entry.track.duration || entry.position < entry.track.duration - 4)).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt),
  };
}

/**
 * Forget imported files: they leave the file list, favourites, playlists and history together,
 * so no reference is left pointing at audio that no longer exists.
 * @param {Library} library @param {string[]} ids
 */
export function removeImportedTracks(library, ids) {
  const gone = new Set(ids);
  if (!library.imports.some(entry => gone.has(entry.id))) return library;
  return {
    ...library,
    imports: library.imports.filter(entry => !gone.has(entry.id)),
    saved: library.saved.filter(id => !gone.has(id)),
    lists: library.lists.map(list => list.ids.some(id => gone.has(id)) ? { ...list, ids: list.ids.filter(id => !gone.has(id)) } : list),
    history: library.history.filter(entry => !gone.has(entry.track.id)),
  };
}

/** @param {Library} library @returns {Library} */
export function clearListeningData(library) {
  return { ...library, history: [], searchHistory: [], totals: emptyTotals, listeningDays: {} };
}

/** Whether nobody has used this library yet: the first opening, when the app introduces itself. */
/** @param {Library} library */
export function isNewLibrary(library) {
  return !library.preferences.welcomed && !library.profile.name && !library.saved.length && !library.lists.length && !library.history.length
    && !library.imports.length && !library.savedAlbums.length && !library.followedArtists.length;
}

const backupKind = 'velason-library-backup';

/**
 * A full copy of the library for a file: favourites, playlists, albums, artists, history, statistics and settings,
 * with the details of every song, album and artist, so restoring it asks no catalog anything. What lives only as a
 * file on this device stays out, except the pictures given in `images` (backupImages.js).
 * @param {Library} library @param {number} [now] @param {object | null} [images]
 */
export function createLibraryBackup(library, now = Date.now(), images = null) {
  return {
    kind: backupKind,
    version: 1,
    createdAt: new Date(now).toISOString(),
    ...(images ? { images } : {}),
    library: {
      saved: [...library.saved],
      lists: library.lists.map(({ id, title, ids, description, letters, sort, source }) => ({ id, title, ids: [...ids], ...(description ? { description } : {}),
        ...(letters ? { letters } : {}), ...(sort ? { sort } : {}), ...(source ? { source } : {}) })),
      folders: library.folders.map(folder => ({ ...folder, ids: [...folder.ids] })),
      onlineTracks: library.onlineTracks.map(track => trackSnapshot(track) ?? providerReference(track)),
      savedAlbums: library.savedAlbums.map(album => ({ ...album })),
      followedArtists: library.followedArtists.map(artist => ({ ...artist })),
      history: library.history.map(entry => ({ ...entry, track: trackSnapshot(entry.track) ?? entry.track })),
      hidden: [...library.hidden],
      searchHistory: [...library.searchHistory],
      totals: { ...library.totals },
      listeningDays: { ...library.listeningDays },
      preferences: { ...library.preferences },
      profile: { name: library.profile.name },
    },
  };
}

/**
 * The library restored from a backup file, replacing `current`. Imported music, the profile photo and playlist
 * covers stay as they are on this device. Throws when the file is not a Ondarco backup.
 * @param {Library} current @param {unknown} raw
 * @returns {Library}
 */
export function restoreLibraryBackup(current, raw) {
  let backup;
  try {
    backup = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    backup = null;
  }
  if (backup?.kind !== backupKind || !backup.library || typeof backup.library !== 'object') {
    throw new Error('Este archivo no es una copia de la biblioteca de Ondarco.');
  }
  const restored = normalizeLibrary({ ...backup.library, imports: [] }, true);
  const own = new Map(current.lists.filter(list => list.cover).map(list => [list.id, list]));
  return {
    ...restored,
    imports: current.imports,
    lists: restored.lists.map(list => withCover(list, own.get(list.id)?.cover, own.get(list.id)?.scene)),
    profile: current.profile.photo ? { ...restored.profile, photo: current.profile.photo } : restored.profile,
  };
}

/** @param {Library} library */
export function exportListeningData(library) {
  return {
    version: 1,
    profile: { name: library.profile.name },
    preferences: { ...library.preferences },
    totals: { ...library.totals },
    listeningDays: { ...library.listeningDays },
    searchHistory: [...library.searchHistory],
    saved: [...library.saved],
    lists: library.lists.map(({ id, title, ids, description, source }) => ({ id, title, ids: [...ids], ...(description ? { description } : {}), ...(source ? { source } : {}) })),
    folders: library.folders.map(({ title, ids }) => ({ title, ids: [...ids] })),
    savedAlbums: library.savedAlbums.map(savedAlbumReference),
    followedArtists: library.followedArtists.map(providerReference),
    history: library.history.map(({ track, lastPlayedAt, position, seconds, plays, completed, skipped }) => ({
      track: remoteCatalogId(track.id) ? providerReference(track) : metadata(track),
      lastPlayedAt, position, seconds, plays, completed, skipped,
    })),
  };
}
