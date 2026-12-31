import { isLibraryRecording, normalizeLibrary, removeImportedTracks, trackSnapshot, updatePreferences, updateProfile } from '../library/listeningLibrary.js';
import { normalizeListeningDays } from '../library/listeningStats.js';
import { normalizeFolders } from '../library/playlistFolders.js';
import { picturesOfList, withCover } from '../library/playlistPictures.js';

/**
 * The same library on the phone and on the computer. Each side goes on by itself, so when they meet there are three of them:
 * the one both had the last time (`base`), this one and the other. What only one of the two has changed is taken from it; what
 * both have, is put together. The first time there is no base, and nothing is taken away: everything of the two stays.
 *
 * Only what belongs to the listener goes from one to the other. The settings are of each device.
 * @typedef {import('../library/listeningLibrary.js').Library} Library
 * @typedef {import('../library/listeningLibrary.js').FolioTrack} FolioTrack
 * @typedef {import('../library/listeningLibrary.js').Playlist} Playlist
 * @typedef {import('../library/listeningLibrary.js').ImportedTrack} ImportedTrack
 * @typedef {import('../library/listeningLibrary.js').ListeningTotals} ListeningTotals
 * @typedef {import('../library/playlistFolders.js').PlaylistFolder} PlaylistFolder
 * @typedef {ListeningTotals & { id: string, position?: number, lastPlayedAt?: number, lastActivityAt: number, lastEventType?: string, lastEventId?: string }} Heard
 * @typedef {{ entries: Heard[], totals: ListeningTotals, days: Record<string, { seconds: number, plays: number }> }} Listening
 * @typedef {{ name: string, photo: string | null, saved: string[], hidden: string[], pinned: string[], lists: Playlist[], folders: PlaylistFolder[],
 *   albums: { id: string }[], artists: { id: string }[], listening: Listening | null }} Shared
 */

const amounts = /** @type {const} */ (['seconds', 'plays', 'completed', 'skipped']);
const hiddenLimit = 500;
const pinnedLimit = 50;
const importName = /^[A-Za-z0-9_-]{1,80}\.(?:mp3|m4a|aac|wav|flac)$/i;

/** Whether two values say the same: the order of the fields, and those without a value, do not count. @param {any} one @param {any} other @returns {boolean} */
export function alike(one, other) {
  if (one === other) return true;
  if (!one || !other || typeof one !== 'object' || typeof other !== 'object') return one == null && other == null;
  if (Array.isArray(one)) return Array.isArray(other) && one.length === other.length && one.every((value, index) => alike(value, other[index]));
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].every(key => alike(one[key], other[key]));
}

/** `next`, or `before` itself when nothing has changed: what is the same is not written nor drawn again. @template T @param {T} before @param {T} next */
const steady = (before, next) => (alike(before, next) ? before : next);

/** What is left of each order when only what the three have is looked at. @param {string[]} base @param {string[]} mine @param {string[]} theirs */
function inCommon(base, mine, theirs) {
  const here = new Set(mine);
  const there = new Set(theirs);
  const all = new Set(base.filter(id => here.has(id) && there.has(id)));
  return [base, mine, theirs].map(ids => ids.filter(id => all.has(id)));
}

/** What a library shares. The history only when it is kept on that device. @param {Library} library @returns {Shared} */
export function sharedOf(library) {
  return {
    name: library.profile.name, photo: library.profile.photo ?? null, saved: library.saved, hidden: library.hidden, pinned: library.preferences.pinned,
    lists: library.lists, folders: library.folders, albums: library.savedAlbums, artists: library.followedArtists,
    listening: library.preferences.historyEnabled === false ? null : {
      entries: library.history.map(({ track, ...heard }) => ({ id: track.id, ...heard })), totals: library.totals, days: library.listeningDays,
    },
  };
}

/** What has come from the other side, kept to what Ondarco understands. @param {any} raw @returns {Shared} */
export function cleanShared(raw) {
  const { saved, hidden, lists, folders, albums, artists, pinned, name, photo, listening } = raw ?? {};
  const library = normalizeLibrary(/** @type {any} */ ({ saved, hidden, lists, folders, savedAlbums: albums, followedArtists: artists, preferences: { pinned }, profile: { name, photo } }), true);
  return { ...sharedOf(library), listening: cleanListening(listening) };
}

/** @param {unknown} value */
const amount = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);
/** @param {any} raw @returns {ListeningTotals} */
const amountsOf = raw => ({ seconds: amount(raw?.seconds), plays: Math.floor(amount(raw?.plays)), completed: Math.floor(amount(raw?.completed)), skipped: Math.floor(amount(raw?.skipped)) });

/** @param {any} raw @returns {Listening | null} */
function cleanListening(raw) {
  if (!raw || !Array.isArray(raw.entries)) return null;
  const seen = new Set();
  /** @type {Heard[]} */
  const entries = [];
  for (const entry of raw.entries) {
    if (typeof entry?.id !== 'string' || !entry.id || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push({ id: entry.id, ...amountsOf(entry), position: amount(entry.position), lastPlayedAt: amount(entry.lastPlayedAt), lastActivityAt: amount(entry.lastActivityAt),
      ...(['start', 'listen', 'complete', 'skip'].includes(entry.lastEventType) ? { lastEventType: entry.lastEventType } : {}),
      lastEventId: typeof entry.lastEventId === 'string' ? entry.lastEventId.slice(0, 120) : '' });
  }
  return { entries, totals: amountsOf(raw.totals), days: normalizeListeningDays(raw.days) };
}

/** What is enough to remember of what both had. @param {Shared} shared @returns {Shared} */
export function baseOf(shared) {
  const { listening } = shared;
  return {
    ...shared, albums: shared.albums.map(({ id }) => ({ id })), artists: shared.artists.map(({ id }) => ({ id })),
    listening: listening && { ...listening, entries: listening.entries.map(({ id, seconds, plays, completed, skipped, lastActivityAt }) => ({ id, seconds, plays, completed, skipped, lastActivityAt })) },
  };
}

/** A library with nothing of its listener: a new one, or one that has been erased. @param {Shared} shared */
export function isBare(shared) {
  return ![shared.saved, shared.lists, shared.albums, shared.artists, shared.listening?.entries ?? []].some(items => items.length);
}

/**
 * Two orders of the same things put together. What only one of the two has changed is as that one left it. Otherwise it is
 * this one, without what the other has taken away and with what it has added, each beside the neighbour it had there.
 * @param {string[] | null | undefined} base @param {string[]} mine @param {string[]} theirs @returns {string[]}
 */
export function mergeIds(base, mine, theirs) {
  if (alike(mine, theirs)) return mine;
  if (base) {
    if (alike(mine, base)) return theirs;
    if (alike(theirs, base)) return mine;
    // The other one has put them in another order, and this one has only added or taken away: it is that order that counts.
    const [was, own, other] = inCommon(base, mine, theirs);
    if (alike(own, was) && !alike(other, was)) return mergeIds(base, theirs, mine);
  }
  const before = new Set(base ?? []);
  const here = new Set(mine);
  const there = new Set(theirs);
  const kept = mine.filter(id => there.has(id) || !before.has(id));
  const staying = new Set(kept);
  /** @type {string[]} */
  const first = [];
  /** @type {Map<string, string[]>} */
  const after = new Map();
  let neighbour = '';
  for (const id of new Set(theirs)) {
    if (staying.has(id)) neighbour = id;
    else if (!here.has(id) && !before.has(id)) {
      if (!neighbour) first.push(id);
      else after.set(neighbour, [...after.get(neighbour) ?? [], id]);
    }
  }
  const next = theirs.find(id => staying.has(id));
  const merged = next === undefined ? [...kept, ...first]
    : kept.flatMap(id => [...(id === next ? first : []), id, ...after.get(id) ?? []]);
  return steady(mine, merged);
}

/** A value of the two: the one that has changed; this one's when both have, and whichever there is without a base. */
/** @template T @param {boolean} known @param {T} was @param {T} mine @param {T} theirs */
const pick = (known, was, mine, theirs) => (mine === theirs ? mine : known ? (mine === was ? theirs : mine) : mine || theirs);

/**
 * Things with a name of their own. One that a side has taken away goes, unless the other has changed it since.
 * @template {{ id: string }} T
 * @param {T[] | undefined} base @param {T[]} mine @param {T[]} theirs @param {(was: T | undefined, mine: T, theirs: T) => T} join @param {(was: T, now: T) => boolean} [touched]
 */
function mergeItems(base, mine, theirs, join, touched) {
  const was = new Map((base ?? []).map(item => [item.id, item]));
  const here = new Map(mine.map(item => [item.id, item]));
  const there = new Map(theirs.map(item => [item.id, item]));
  /** @param {T[]} items */
  const ids = items => items.map(item => item.id);
  const order = [...mergeIds(base && ids(base), ids(mine), ids(theirs))];
  if (base && touched) {
    const staying = new Set(order);
    for (const item of base) {
      const left = here.get(item.id) ?? there.get(item.id);
      if (left && !staying.has(item.id) && touched(item, left)) order.push(item.id);
    }
  }
  return steady(mine, order.map(id => {
    const own = here.get(id);
    const other = there.get(id);
    return own && other ? join(was.get(id), own, other) : /** @type {T} */ (own ?? other);
  }));
}

/** @param {string} title */
const titleKey = title => title.trim().toLowerCase();
/** @param {unknown} value */
const plainly = value => (typeof value === 'string' ? titleKey(value) : value);
/**
 * Whether what the other side says is lost: both have changed it since, each in its own way, or had it before they met. That it is
 * written with a capital letter or without one is not worth telling.
 * @template T @param {boolean} known @param {T} was @param {T} mine @param {T} theirs
 */
const clashes = (known, was, mine, theirs) => Boolean(theirs) && plainly(mine) !== plainly(theirs) && (known ? mine !== was && theirs !== was : Boolean(mine));

/** Whether both have put the same songs in another order, and not in the same one. @param {string[] | undefined} base @param {string[]} mine @param {string[]} theirs */
function turned(base, mine, theirs) {
  if (!base || alike(mine, theirs)) return false;
  const [was, own, other] = inCommon(base, mine, theirs);
  return !alike(own, was) && !alike(other, was) && !alike(own, other);
}

/** @typedef {(clash: import('./clash.js').Clash) => void} OnClash */

/** @param {Playlist | undefined} was @param {Playlist} mine @param {Playlist} theirs @param {OnClash} onClash @returns {Playlist} */
function mergeList(was, mine, theirs, onClash) {
  const known = Boolean(was);
  /** @type {Playlist} */
  const list = { id: mine.id, title: pick(known, was?.title ?? '', mine.title, theirs.title), ids: mergeIds(was?.ids, mine.ids, theirs.ids) };
  const description = pick(known, was?.description, mine.description, theirs.description);
  const cover = pick(known, was?.cover, mine.cover, theirs.cover);
  const letters = pick(known, was?.letters, mine.letters, theirs.letters);
  const sort = pick(known, was?.sort, mine.sort, theirs.sort);
  const source = pick(known, was?.source, mine.source, theirs.source);
  if (clashes(known, was?.title, mine.title, theirs.title)) onClash({ what: 'title', kept: mine.title, lost: theirs.title });
  if (clashes(known, was?.description, mine.description, theirs.description)) onClash({ what: 'description', of: list.title, kept: mine.description ?? '', lost: theirs.description });
  if (clashes(known, was?.cover, mine.cover, theirs.cover)) onClash({ what: 'cover', of: list.title });
  if (turned(was?.ids, mine.ids, theirs.ids)) onClash({ what: 'order', of: list.title });
  if (description) list.description = description;
  if (cover) list.cover = cover;
  // The one without words is of the cover that stays, whichever side it comes from.
  const scene = (cover === mine.cover && mine.scene) || (cover === theirs.cover && theirs.scene);
  if (cover && scene) list.scene = scene;
  if (letters) list.letters = letters;
  if (sort) list.sort = sort;
  if (source) list.source = source;
  return steady(mine, list);
}

/** @param {PlaylistFolder | undefined} was @param {PlaylistFolder} mine @param {PlaylistFolder} theirs @param {OnClash} onClash */
function mergeFolder(was, mine, theirs, onClash) {
  if (clashes(Boolean(was), was?.title, mine.title, theirs.title)) onClash({ what: 'folder', kept: mine.title, lost: theirs.title });
  return steady(mine, { id: mine.id, title: pick(Boolean(was), was?.title ?? '', mine.title, theirs.title), ids: mergeIds(was?.ids, mine.ids, theirs.ids) });
}

/** An album or an artist, by whichever knows its details. @template {{ id: string }} T @param {T | undefined} _ @param {T} mine @param {T} theirs */
const mergeSaved = (_, mine, theirs) => (Object.keys(mine).length >= Object.keys(theirs).length ? mine : theirs);

/** @param {number} was @param {number} mine @param {number} theirs */
const sum = (was, mine, theirs) => Math.max(0, mine + theirs - was);

/**
 * What was heard on each side since the last time is added up. Without a base the two are added too, unless one of the
 * libraries began as a copy of the other (a backup, or two that were in step before): then it would count twice.
 * @param {Listening | null | undefined} base @param {Listening | null} mine @param {Listening | null} theirs @returns {Listening | null}
 */
function mergeListening(base, mine, theirs) {
  if (!mine || !theirs) return null;
  // With a past in common that they say the same is not enough: two phones that have each heard a song once more add up to two.
  if (!base && alike(mine, theirs)) return mine;
  const here = new Map(mine.entries.map(entry => [entry.id, entry]));
  const there = new Map(theirs.entries.map(entry => [entry.id, entry]));
  const was = new Map((base?.entries ?? []).map(entry => [entry.id, entry]));
  const copied = !base && mine.entries.some(entry => entry.lastEventId && entry.lastEventId === there.get(entry.id)?.lastEventId);
  /** @template {Partial<ListeningTotals>} T @param {T | undefined} before @param {T} one @param {T} other @param {(keyof T)[]} keys @returns {T} */
  const added = (before, one, other, keys) => /** @type {T} */ (Object.fromEntries(keys.map(key => {
    const [own, others] = [Number(one[key] ?? 0), Number(other[key] ?? 0)];
    return [key, copied ? Math.max(own, others) : sum(Number(before?.[key] ?? 0), own, others)];
  })));
  /** @type {Heard[]} */
  const entries = [];
  for (const id of new Set([...here.keys(), ...there.keys()])) {
    const own = here.get(id);
    const other = there.get(id);
    const before = was.get(id);
    if (own && other) {
      const last = own.lastActivityAt >= other.lastActivityAt ? own : other;
      entries.push({ ...last, ...added(before, own, other, [...amounts]), lastPlayedAt: Math.max(own.lastPlayedAt ?? 0, other.lastPlayedAt ?? 0) });
    } else {
      const one = /** @type {Heard} */ (own ?? other);
      // Taken off the history on the other side, and not heard again since.
      if (before && before.lastActivityAt >= one.lastActivityAt) continue;
      entries.push(before ? { ...one, ...added(before, one, { ...one, seconds: 0, plays: 0, completed: 0, skipped: 0 }, [...amounts]) } : one);
    }
  }
  entries.sort((one, other) => other.lastActivityAt - one.lastActivityAt);
  const none = { seconds: 0, plays: 0 };
  const days = Object.fromEntries([...new Set([...Object.keys(mine.days), ...Object.keys(theirs.days)])].sort()
    .map(day => /** @type {const} */ ([day, added(base?.days[day] ?? none, mine.days[day] ?? none, theirs.days[day] ?? none, ['seconds', 'plays'])]))
    .filter(([, day]) => day.seconds || day.plays));
  return { entries: steady(mine.entries, entries), totals: steady(mine.totals, added(base?.totals, mine.totals, theirs.totals, [...amounts])), days: steady(mine.days, days) };
}

/** The playlists and folders of the other side that are ones of this, made on each by its own hand: their id here. @param {Shared} mine @param {Shared} theirs */
function twins(mine, theirs) {
  const found = new Map();
  const used = new Set(theirs.lists.map(list => list.id));
  const own = new Set(mine.lists.map(list => list.id));
  for (const list of theirs.lists) {
    if (own.has(list.id)) continue;
    const songs = new Set(list.ids);
    const twin = mine.lists.find(other => {
      if (used.has(other.id) || titleKey(other.title) !== titleKey(list.title)) return false;
      const both = other.ids.filter(id => songs.has(id)).length;
      return Boolean(list.source && list.source === other.source) || both >= Math.min(songs.size, other.ids.length) / 2;
    });
    if (twin) {
      used.add(twin.id);
      found.set(list.id, twin.id);
    }
  }
  for (const folder of theirs.folders) {
    const twin = mine.folders.find(other => titleKey(other.title) === titleKey(folder.title));
    if (twin && twin.id !== folder.id && !theirs.folders.some(other => other.id === twin.id)) found.set(folder.id, twin.id);
  }
  return found;
}

/** @param {Shared} shared @param {Map<string, string>} names @returns {Shared} */
function renamed(shared, names) {
  if (!names.size) return shared;
  /** @param {string} id */
  const now = id => names.get(id) ?? id;
  return { ...shared, pinned: shared.pinned.map(now), lists: shared.lists.map(list => ({ ...list, id: now(list.id) })),
    folders: shared.folders.map(folder => ({ ...folder, id: now(folder.id), ids: folder.ids.map(now) })) };
}

/**
 * This library and the other one as one. `base` is what both had the last time, or null; `onClash` hears of what both had changed.
 * @param {Shared | null} base @param {Shared} mine @param {Shared} other @param {OnClash} [onClash] @returns {Shared}
 */
export function mergeShared(base, mine, other, onClash = () => {}) {
  const theirs = base ? other : renamed(other, twins(mine, other));
  const known = Boolean(base);
  const lists = mergeItems(base?.lists, mine.lists, theirs.lists, (was, own, their) => mergeList(was, own, their, onClash), (was, now) => !alike(was, now));
  const folders = mergeItems(base?.folders, mine.folders, theirs.folders, (was, own, their) => mergeFolder(was, own, their, onClash));
  if (clashes(known, base?.name, mine.name, theirs.name)) onClash({ what: 'name', kept: mine.name, lost: theirs.name });
  if (clashes(known, base?.photo, mine.photo, theirs.photo)) onClash({ what: 'photo' });
  return {
    name: pick(known, base?.name ?? '', mine.name, theirs.name), photo: pick(known, base?.photo ?? null, mine.photo, theirs.photo),
    saved: mergeIds(base?.saved, mine.saved, theirs.saved), hidden: mergeIds(base?.hidden, mine.hidden, theirs.hidden).slice(0, hiddenLimit),
    pinned: mergeIds(base?.pinned, mine.pinned, theirs.pinned).slice(0, pinnedLimit),
    lists, folders: steady(mine.folders, normalizeFolders(folders, lists.map(list => list.id))),
    albums: mergeItems(base?.albums, mine.albums, theirs.albums, mergeSaved), artists: mergeItems(base?.artists, mine.artists, theirs.artists, mergeSaved),
    listening: mergeListening(base?.listening, mine.listening, theirs.listening),
  };
}

/** The songs a library speaks of. @param {Shared} shared */
export function songsOf(shared) {
  return new Set([...shared.saved, ...shared.lists.flatMap(list => list.ids), ...shared.listening?.entries.map(entry => entry.id) ?? []]);
}

/** The songs this library knows, by id: only those with a title. @param {Library} library @param {FolioTrack[]} [more] */
function knownSongs(library, more = []) {
  return new Map([...more, ...library.history.map(entry => entry.track), ...library.onlineTracks].filter(track => track?.title).map(track => [track.id, track]));
}

/** The songs this library would have without knowing what they are called. @param {Library} library @param {Shared} shared */
export function missingDetails(library, shared) {
  const known = knownSongs(library);
  const files = new Set(library.imports.map(entry => entry.id));
  return [...songsOf(shared)].filter(id => !known.has(id) && !files.has(id));
}

/** @param {unknown} url */
const online = url => typeof url === 'string' && /^https?:/.test(url);

/** A song as another device can use it: without where its file is on this one. @param {FolioTrack} track */
function travelling(track) {
  const snapshot = trackSnapshot(track);
  if (!snapshot?.title) return null;
  const { source: _source, filename: _filename, ...song } = snapshot;
  return { ...song, artworkUrl: online(song.artworkUrl) ? song.artworkUrl : undefined, thumbnailUrl: online(song.thumbnailUrl) ? song.thumbnailUrl : undefined,
    artworkUrls: song.artworkUrls?.filter(online), artworkLargeUrls: song.artworkLargeUrls?.filter(online), thumbnailUrls: song.thumbnailUrls?.filter(online) };
}

/** What this library knows of some songs, for the other side. @param {Library} library @param {Iterable<string>} ids @returns {FolioTrack[]} */
export function detailsOf(library, ids) {
  const known = knownSongs(library);
  return [...ids].flatMap(id => {
    const track = known.get(id);
    return (track && travelling(track)) ?? [];
  });
}

/** Songs that have come from the other side. @param {unknown} raw @returns {FolioTrack[]} */
export function cleanDetails(raw) {
  return Array.isArray(raw) ? raw.flatMap(track => (track && typeof track === 'object' && travelling(track)) || []) : [];
}

/** An imported file as the other device hears of it: that one reads its tags and its cover by itself. @param {ImportedTrack} entry @returns {ImportedTrack} */
export function travellingImport({ id, filename, title, artist, album }) {
  return { id, filename, title, artist, album };
}

/** @param {any} raw @returns {ImportedTrack | null} */
export function cleanImport(raw) {
  if (typeof raw?.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(raw.id) || typeof raw.filename !== 'string' || !importName.test(raw.filename)) return null;
  /** @param {unknown} value */
  const text = value => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 240) : undefined);
  return { id: raw.id, filename: raw.filename, title: text(raw.title) ?? 'Pista sin título', artist: text(raw.artist), album: text(raw.album) };
}

/** The library with what the two sides have come to. What has not changed stays as it was. @param {Library} library @param {Shared} shared @param {FolioTrack[]} [details] @returns {Library} */
export function withShared(library, shared, details = []) {
  const known = knownSongs(library, details);
  const next = { ...library, saved: steady(library.saved, shared.saved), lists: steady(library.lists, shared.lists), folders: steady(library.folders, shared.folders),
    hidden: steady(library.hidden, shared.hidden), savedAlbums: steady(library.savedAlbums, shared.albums), followedArtists: steady(library.followedArtists, shared.artists) };
  if (next.saved !== library.saved || next.lists !== library.lists) {
    const wanted = new Set([...next.saved, ...next.lists.flatMap(list => list.ids)].filter(isLibraryRecording));
    const kept = library.onlineTracks.filter(track => wanted.delete(track.id)).map(track => (track.title ? track : known.get(track.id) ?? track));
    next.onlineTracks = steady(library.onlineTracks, [...kept, ...Array.from(wanted, id => known.get(id) ?? { id })]);
  }
  if (shared.listening && library.preferences.historyEnabled !== false) {
    const before = new Map(library.history.map(entry => [entry.track.id, entry]));
    const history = shared.listening.entries.flatMap(({ id, ...heard }) => {
      const entry = before.get(id);
      const track = entry?.track ?? known.get(id) ?? (isLibraryRecording(id) ? { id } : null);
      return track ? [steady(entry, /** @type {any} */ ({ ...heard, track }))] : [];
    });
    const same = history.length === library.history.length && history.every((entry, index) => entry === library.history[index]);
    if (!same) next.history = /** @type {Library['history']} */ (history);
    next.totals = steady(library.totals, shared.listening.totals);
    next.listeningDays = steady(library.listeningDays, shared.listening.days);
  }
  const changed = /** @type {(keyof Library)[]} */ (Object.keys(next)).some(key => next[key] !== library[key]) ? next : library;
  const pinned = steady(changed.preferences.pinned, shared.pinned);
  return updateProfile(pinned === changed.preferences.pinned ? changed : updatePreferences(changed, { pinned }), { name: shared.name, photo: shared.photo ?? /** @type {any} */ (null) });
}

/**
 * What the two sides have come to, in the library as it is now, which may have changed since `given`, the one that was sent.
 * @param {Library} library @param {Shared} given @param {Shared} merged @param {{ details?: FolioTrack[], gone?: string[] }} [more] `gone` are the files that are to be deleted
 */
export function applyMerged(library, given, merged, { details = [], gone = [] } = {}) {
  const own = removeImportedTracks(library, gone);
  return withShared(own, mergeShared(given, sharedOf(own), merged), details);
}

/** The pictures a library uses: the covers of its playlists, with and without their words, and the photo. @param {Shared} shared */
export function picturesOf(shared) {
  return new Set(/** @type {string[]} */ ([shared.photo, ...shared.lists.flatMap(picturesOfList)].filter(Boolean)));
}

/** Without the pictures that are nowhere any more. @param {Shared} shared @param {Set<string>} lost @returns {Shared} */
export function withoutPictures(shared, lost) {
  if (!lost.size) return shared;
  return { ...shared, photo: shared.photo && lost.has(shared.photo) ? null : shared.photo, lists: shared.lists.map(list => {
    if (list.cover && lost.has(list.cover)) return withCover(list);
    return list.scene && lost.has(list.scene) ? withCover(list, list.cover) : list;
  }) };
}
