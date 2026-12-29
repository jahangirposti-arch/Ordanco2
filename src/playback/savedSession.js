import { remoteCatalogId, remotePlaceholder, restoredTrack } from '../catalog/remoteCatalog.js';
import { isLibraryRecording, trackSnapshot } from '../library/listeningLibrary.js';
import { keepCover } from '../library/videoThumbnails.js';
import { normalizePlaybackQueue } from './playbackQueue.js';

/**
 * What is kept of what was playing, so that the app opens with it. The session is a list of ids; the title, the cover and
 * the rest of its songs come from the device as well, never from the network: the song you left has to be there at once,
 * with a slow connection or with none. What nobody on the device knows is shown as pending and asked for afterwards.
 *
 * @typedef {import('../library/listeningLibrary.js').FolioTrack & { metadataPending?: boolean, queued?: boolean, recommended?: boolean, blended?: boolean }} SessionTrack
 * @typedef {Omit<import('./playbackQueue.js').PlaybackQueue, 'revision' | 'repeat'>} Session
 * @typedef {{ current?: unknown, history?: unknown, heard?: unknown, order?: unknown, upNext?: unknown, marks?: unknown, shuffle?: unknown, seconds?: unknown, duration?: unknown }} StoredSession
 */

export const sessionKey = 'folio.playback.v1';
/** The details of the songs of the session that are in no other place of the device. */
export const sessionSongsKey = 'folio.playback.songs.v1';

// A song takes up to 1.7 KB, and Android neither reads a value over 2 MB nor keeps more than 6 MB in all.
const keptSongs = 400;
// The songs that are written again as soon as one of them is missing: with a longer queue, not each time one of its last ones is.
const nearSongs = 200;
const marks = /** @type {const} */ (['queued', 'recommended', 'blended']);

/** @param {unknown} value */
const validSeconds = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);
/** @param {unknown} value @returns {string[]} */
const idList = value => (Array.isArray(value) ? value.filter(id => typeof id === 'string') : []);

/**
 * The songs of a session from a catalogue that asks for them by id, each once: first those that will be needed first.
 * @param {Session} session @returns {SessionTrack[]}
 */
function catalogSongs({ current, upNext, history, heard, order }) {
  const songs = new Map();
  for (const track of [...(current ? [current] : []), ...upNext, ...history.slice().reverse(), ...heard, ...order]) {
    if (!songs.has(track.id) && remoteCatalogId(track.id) && remoteCatalogId(track.id) !== 'retired') songs.set(track.id, track);
  }
  return [...songs.values()];
}

/** The songs of a private session (`unseen`) are not among those that were heard. @param {Session} session @param {Set<string>} unseen */
function withoutUnseen(session, unseen) {
  if (!unseen.size) return session;
  /** @param {SessionTrack[]} tracks */
  const seen = tracks => tracks.filter(track => !unseen.has(track.id));
  return { ...session, history: seen(session.history), heard: seen(session.heard) };
}

/**
 * The session as it is stored, or null when there is nothing to keep.
 * @param {Session} full @param {number} seconds @param {number} duration @param {boolean} ended @param {Set<string>} unseen
 */
export function packSession(full, seconds, duration, ended, unseen) {
  const { current, history, heard, order, upNext, shuffle } = withoutUnseen(full, unseen);
  if (!current && !history.length && !order.length && !upNext.length && !shuffle) return null;
  /** @param {SessionTrack} track */
  const toId = track => track.id;
  return JSON.stringify({
    current: current ? toId(current) : null,
    history: history.slice(-100).map(toId),
    heard: heard.map(toId),
    order: order.map(toId),
    upNext: upNext.map(toId),
    // Which songs of the queue were put there by hand, or recommended, for its sections (queueSections).
    marks: Object.fromEntries(marks.map(mark => [mark, upNext.filter(track => /** @type {SessionTrack} */ (track)[mark]).map(toId)])),
    shuffle,
    seconds: ended ? 0 : seconds,
    duration: current?.providerId === 'audius' || current?.live ? 0 : duration,
  });
}

/**
 * The songs whose details have to be written for the next opening, or null when what is stored (`kept`, their ids) will do.
 * Those of the library are already on the device, except Audius's, of which it only keeps the id.
 * @param {Session} full @param {Set<string>} unseen @param {SessionTrack[]} knownTracks @param {Set<string>} kept
 */
export function songsToKeep(full, unseen, knownTracks, kept) {
  const known = new Set(knownTracks.filter(track => track.title && remoteCatalogId(track.id) !== 'audius').map(track => track.id));
  const songs = catalogSongs(withoutUnseen(full, unseen)).filter(track => track.title && !track.metadataPending && !known.has(track.id));
  if (songs.slice(0, nearSongs).every(track => kept.has(track.id))) return null;
  return songs.slice(0, keptSongs).map(trackSnapshot);
}

/** @param {string | null | undefined} raw @returns {SessionTrack[]} */
export function readSongs(raw) {
  try {
    const stored = JSON.parse(raw ?? '[]');
    return Array.isArray(stored) ? stored.filter(track => typeof track?.id === 'string' && track.title) : [];
  } catch {
    return [];
  }
}

/** Every id of a stored session. @param {StoredSession} stored */
const storedIds = stored => [...idList([stored.current]), ...[stored.upNext, stored.history, stored.order, stored.heard].flatMap(idList)];

/**
 * A stored session with its songs, and what is still to be asked. Nothing here waits for the network.
 * @param {string} raw
 * @param {{
 *   songs: SessionTrack[], localTracks: SessionTrack[], knownTracks: SessionTrack[],
 *   findRecordings: (ids: string[]) => Promise<SessionTrack[]>, recall: (ids: string[]) => Promise<SessionTrack[]>,
 * }} device what the device knows: the songs kept with the session, its own files, the library and the history, the recordings
 *   of MusicBrainz and, for a session of an older version, the songs the catalogue has shown lately
 */
export async function unpackSession(raw, { songs, localTracks, knownTracks, findRecordings, recall }) {
  /** @type {StoredSession | null} */
  const stored = JSON.parse(raw);
  if (!stored || typeof stored !== 'object') return null;
  const ids = new Set(storedIds(stored));
  const own = new Map(localTracks.map(track => [track.id, track]));
  const recordings = [...ids].filter(id => isLibraryRecording(id) && !remoteCatalogId(id));
  if (recordings.length) for (const entry of await findRecordings(recordings).catch(() => [])) own.set(entry.id, entry);

  /** @type {Map<string, SessionTrack>} */
  const details = new Map();
  for (const track of [...songs, ...knownTracks]) {
    if (track.title && ids.has(track.id)) details.set(track.id, keepCover(track, details.get(track.id)));
  }
  const remote = [...ids].filter(id => !own.has(id) && remoteCatalogId(id) && remoteCatalogId(id) !== 'retired');
  const unknown = remote.filter(id => !details.has(id));
  if (unknown.length) for (const track of await recall(unknown).catch(() => [])) details.set(track.id, track);

  const fromCatalog = new Set(remote);
  /** @param {string} id @returns {SessionTrack | null} */
  const find = id => (fromCatalog.has(id) ? details.get(id) ?? remotePlaceholder(id, true) : own.get(id) ?? null);
  /** @param {unknown} list */
  const findAll = list => idList(list).flatMap(id => find(id) ?? []);
  const given = /** @type {Record<string, unknown>} */ (stored.marks && typeof stored.marks === 'object' ? stored.marks : {});
  const marked = marks.map(mark => /** @type {const} */ ([mark, new Set(idList(given[mark]))]));
  /** @param {SessionTrack} track */
  const withMarks = track => {
    const its = marked.filter(([, list]) => list.has(track.id));
    return its.length ? { ...track, ...Object.fromEntries(its.map(([mark]) => [mark, true])) } : track;
  };
  const current = typeof stored.current === 'string' ? find(stored.current) : null;
  const duration = validSeconds(current?.duration) || validSeconds(stored.duration);
  return {
    session: {
      current: current && duration ? { ...current, duration } : current,
      history: findAll(stored.history),
      // Older sessions only kept the history (normalizePlaybackQueue).
      heard: /** @type {SessionTrack[]} */ (Array.isArray(stored.heard) ? findAll(stored.heard) : undefined),
      order: findAll(stored.order),
      upNext: findAll(stored.upNext).map(withMarks),
      shuffle: stored.shuffle === true,
    },
    seconds: validSeconds(stored.seconds),
    // Songs and stations of open catalogues can be withdrawn or change: they are checked once there is a connection.
    toCheck: remote.filter(id => details.has(id) && ['audius', 'radio'].includes(String(remoteCatalogId(id)))),
  };
}

/** The ids to ask the catalogues about: the songs nobody on the device knew, and those `toCheck`. @param {Session} session @param {Set<string>} toCheck */
export const songsToAsk = (session, toCheck) => catalogSongs(session).filter(track => track.metadataPending || toCheck.has(track.id)).map(track => track.id);

/**
 * The session with what the catalogues have answered about these `ids`. One they know nothing of is no longer available;
 * one they could not say anything about yet goes on as it was.
 * @param {import('./playbackQueue.js').PlaybackQueue} session @param {SessionTrack[]} tracks @param {Set<string>} ids
 */
export function refreshMetadata(session, tracks, ids) {
  const byId = new Map(tracks.map(track => [track.id, track]));
  /** @param {SessionTrack} track @returns {SessionTrack} */
  const refresh = track => {
    if (!ids.has(track.id)) return track;
    const fresh = restoredTrack(track.id, byId.get(track.id), track.metadataPending ? undefined : track, false);
    if (fresh === track) return track;
    const its = marks.filter(mark => track[mark]);
    return its.length ? { ...fresh, ...Object.fromEntries(its.map(mark => [mark, true])) } : fresh;
  };
  const refreshed = normalizePlaybackQueue({
    ...session,
    current: session.current && refresh(session.current),
    history: session.history.map(refresh),
    heard: session.heard.map(refresh),
    order: session.order.map(refresh),
    upNext: session.upNext.map(refresh),
  });
  return { ...refreshed, repeat: session.repeat, revision: session.revision };
}
