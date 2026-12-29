import { picturesOfList, withCover } from './playlistPictures.js';

/**
 * The pictures a backup of the library carries: the covers of the playlists and the profile photo, as base64 beside the
 * library itself. Pure, so what comes in a file is checked before anything is written.
 */

// Kept small enough for the file to be written, shared and read back in memory on any phone.
export const imageLimit = 4 * 1024 * 1024;
export const imagesLimit = 24 * 1024 * 1024;

/** Every picture of the library that is a file of its own: those of a backup, and the covers without their words, which only this device has. */
export const libraryPictures = library => [...new Set([...libraryImages(library), ...library.lists.flatMap(picturesOfList)])];

const imageName = /^[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp|heic)$/i;
const base64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** The picture files the library uses, each once. */
export function libraryImages(library) {
  return [...new Set([library.profile.photo, ...library.lists.map(list => list.cover)].filter(Boolean))];
}

/** Which playlist (by id) and profile each saved file belongs to. @param {Map<string, string>} files name to base64 */
export function imagesOfBackup(library, files) {
  return {
    files: Object.fromEntries(files),
    covers: Object.fromEntries(library.lists.filter(list => files.has(list.cover)).map(list => [list.id, list.cover])),
    ...(files.has(library.profile.photo) ? { photo: library.profile.photo } : {}),
  };
}

/**
 * The pictures of a backup that can be restored: `owner` is the id of a playlist, or null for the profile photo.
 * Anything damaged, too big or of a playlist that is not there is left out.
 * @param {any} backup @param {{ lists: { id: string }[] }} library
 * @returns {{ owner: string | null, extension: string, data: string }[]}
 */
export function restorableImages(backup, library) {
  const images = backup?.images;
  if (!images || typeof images !== 'object') return [];
  const known = new Set(library.lists.map(list => list.id));
  const wanted = [...Object.entries(images.covers ?? {}).filter(([id]) => known.has(id)), ...(images.photo ? [[null, images.photo]] : [])];
  return wanted.flatMap(([owner, name]) => {
    const extension = typeof name === 'string' ? imageName.exec(name)?.[1].toLowerCase() : null;
    const data = extension && Object.hasOwn(images.files ?? {}, name) ? images.files[name] : null;
    if (typeof data !== 'string' || data.length > imageLimit * 1.4 || !base64.test(data)) return [];
    return [{ owner, extension, data }];
  });
}

/** The library with the pictures written on this device. @param {{ owner: string | null, filename: string }[]} written */
export function withRestoredImages(library, written) {
  if (!written.length) return library;
  const covers = new Map(written.filter(item => item.owner !== null).map(item => [item.owner, item.filename]));
  const photo = written.find(item => item.owner === null)?.filename;
  return {
    ...library,
    lists: library.lists.map(list => covers.has(list.id) ? withCover(list, covers.get(list.id)) : list),
    profile: photo ? { ...library.profile, photo } : library.profile,
  };
}
