import { Platform } from 'react-native';
import { useEffect, useMemo } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Directory, File, FileMode } from 'expo-file-system';
import { readAudioTags } from './audioTags.js';
import { createLibraryId } from './createLibraryId.js';

const musicDirectory = FileSystem.documentDirectory + 'music/';
const coverDirectory = FileSystem.documentDirectory + 'covers/';
const imageExtensions = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic']);
const artworkDirectory = musicDirectory + 'artwork/';
const extensions = new Set(['mp3', 'm4a', 'aac', 'wav', 'flac']);
const ownFilename = /^[A-Za-z0-9_-]+\.(?:mp3|m4a|aac|wav|flac)$/i;
// How much of two files that weigh the same is looked at, at the start, in the middle and at the end, to know if they are one.
const sampleSize = 32 * 1024;
// What choosing files, sharing and the moving covers of the lock screen leave in the cache.
const leftovers = /^(?:DocumentPicker|VelasonAnimatedArtwork|song-list|Ondarco-biblioteca-.*\.json|ReactNative-snapshot-image.*)$/;

function importedTrack(entry) {
  return {
    ...entry,
    artist: entry.artist || 'Tu música',
    genre: 'Archivo local',
    color: '#A7ABC9',
    ink: '#252950',
    // 0 is of a file that does not say it.
    duration: entry.duration || undefined,
    source: { uri: musicDirectory + entry.filename },
    artworkUrl: ownFilename.test(entry.filename) && ['jpg', 'png'].includes(entry.coverFormat)
      ? artworkDirectory + entry.filename + '.' + entry.coverFormat : undefined,
  };
}

/** Whether the file still has something to say: those that were added before the app read every kind did not say it all. */
function needsFileMetadata(entry) {
  return (!entry.metadataRead || entry.duration === undefined) && ownFilename.test(entry.filename);
}

/** Opens a file of the app to read it by parts. Whoever opens it closes it. */
async function openMusic(filename) {
  const uri = musicDirectory + filename;
  const { size } = await FileSystem.getInfoAsync(uri);
  const handle = new File(uri).open(FileMode.ReadOnly);
  return {
    size: size ?? 0,
    async read(offset, length) {
      handle.offset = offset;
      return handle.readBytes(length);
    },
    close: () => handle.close(),
  };
}

/** Whether two files that weigh the same are the same one. */
async function sameContent(one, other, size) {
  const files = [];
  try {
    for (const filename of [one, other]) files.push(await openMusic(filename));
    for (const at of new Set([0, Math.max(0, Math.floor((size - sampleSize) / 2)), Math.max(0, size - sampleSize)])) {
      const [mine, theirs] = await Promise.all(files.map(file => file.read(at, sampleSize)));
      if (mine.length !== theirs.length || mine.some((byte, index) => byte !== theirs[index])) return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    files.forEach(file => file.close());
  }
}

/** Finds, among what the library has, the file that has just come in. The size of each is asked for once. */
function createRepeatFinder(imports) {
  let sizes = null;
  const sizeOf = filename => FileSystem.getInfoAsync(musicDirectory + filename).then(info => (info.exists ? info.size : 0), () => 0);
  return {
    async find(filename) {
      const size = await sizeOf(filename);
      if (!size) return null;
      sizes ??= await Promise.all(imports.filter(entry => ownFilename.test(entry.filename)).map(async entry => ({ entry, size: await sizeOf(entry.filename) })));
      for (const known of sizes) if (known.size === size && await sameContent(known.entry.filename, filename, size)) return known.entry;
      return null;
    },
    async add(entry) { sizes?.push({ entry, size: await sizeOf(entry.filename) }); },
  };
}

async function withFileMetadata(entry, signal) {
  if (!needsFileMetadata(entry) || signal?.aborted) return entry;
  let tags;
  try {
    const file = await openMusic(entry.filename);
    try {
      tags = await readAudioTags(file);
    } finally {
      file.close();
    }
  } catch {
    return entry;
  }
  if (signal?.aborted) return entry;
  const { cover, duration = 0, ...fields } = tags;
  // One that was read before the app knew how long it is already has its name.
  if (entry.metadataRead) return { ...entry, duration };
  const updated = { ...entry, ...fields, duration, metadataRead: true };
  if (cover) {
    try {
      const directory = new Directory(artworkDirectory);
      directory.create({ intermediates: true, idempotent: true });
      const image = new File(directory, entry.filename + '.' + cover.format);
      image.write(cover.data);
      updated.coverFormat = cover.format;
    } catch {
      // Keep the audio and text tags when the artwork cannot be written.
    }
  }
  return updated;
}

export function useImportedTracks(imports, ready, setLibrary) {
  useEffect(() => {
    if (!ready) return;
    const missing = imports.filter(needsFileMetadata);
    if (!missing.length) return;
    const controller = new AbortController();
    async function readExistingFiles() {
      const updates = new Map();
      for (const entry of missing) {
        const updated = await withFileMetadata(entry, controller.signal);
        if (controller.signal.aborted) return;
        if (updated !== entry) updates.set(entry.id, updated);
      }
      if (updates.size) setLibrary(previous => ({
        ...previous,
        imports: previous.imports.map(entry => {
          const update = updates.get(entry.id);
          return update?.filename === entry.filename && needsFileMetadata(entry) ? update : entry;
        }),
      }));
    }
    readExistingFiles();
    return () => controller.abort();
  }, [imports, ready, setLibrary]);
  return useMemo(() => imports.map(importedTrack), [imports]);
}

/**
 * Copies music into the app: the files `given`, which a computer has already chosen, or those picked in the dialog of the system.
 * One that is among the `imports` of the library, or twice in what is given, is not kept again: it is in `repeated`.
 */
export async function importMusic(given, imports = []) {
  const result = given ? { canceled: false, assets: given } : await DocumentPicker.getDocumentAsync({
    type: ['audio/*', 'application/octet-stream'],
    multiple: true,
    // Android's picker grants access to the selected URI for the immediate copy.
    copyToCacheDirectory: Platform.OS !== 'android',
  });
  const added = [];
  const repeated = [];
  let failed = 0;
  if (result.canceled) return { added, repeated, failed };

  await FileSystem.makeDirectoryAsync(musicDirectory, { intermediates: true });
  const repeats = createRepeatFinder(imports);
  for (const asset of result.assets) {
    const name = asset.name.trim();
    const extension = name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
    if (!extensions.has(extension)) {
      failed++;
      continue;
    }
    const id = createLibraryId();
    const filename = id + '.' + extension;
    const destination = musicDirectory + filename;
    try {
      await FileSystem.copyAsync({ from: asset.uri, to: destination });
      const known = await repeats.find(filename);
      if (known) {
        repeated.push(known);
        await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => {});
        continue;
      }
      const title = name.slice(0, -(extension.length + 1)).trim() || 'Pista sin título';
      const entry = await withFileMetadata({ id, filename, title });
      added.push(entry);
      await repeats.add(entry);
    } catch {
      failed++;
      await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => {});
    }
  }
  return { added, repeated, failed };
}

/** Local URI of a playlist cover chosen by the listener. */
export function playlistCoverUri(filename) {
  return filename ? coverDirectory + filename : undefined;
}

/** An image chosen in the system picker, not kept yet: where it is and its format, or null if cancelled. */
export async function pickCoverImage() {
  const result = await DocumentPicker.getDocumentAsync({ type: ['image/*'], multiple: false, copyToCacheDirectory: Platform.OS !== 'android' });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const extension = asset.name?.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
    ?? (asset.mimeType === 'image/png' ? 'png' : 'jpg');
  if (!imageExtensions.has(extension)) throw new Error('Formato de imagen no compatible');
  return { uri: asset.uri, extension };
}

/** Copy an image chosen in the system picker into the app's documents. Returns its file name, or null if cancelled. */
export async function pickPlaylistCover(playlistId) {
  const image = await pickCoverImage();
  return image ? savePlaylistCoverImage(playlistId, image.uri, image.extension) : null;
}

/** Keep an image (drawn in the app, or chosen by the listener) as a playlist's cover. Returns its file name, which ends in `mark`. */
export async function savePlaylistCoverImage(playlistId, uri, extension = /\.png$/i.test(uri) ? 'png' : 'jpg', mark = '') {
  const safeId = String(playlistId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'playlist';
  const filename = `${safeId}-${Date.now().toString(36)}${mark}.${extension}`;
  await FileSystem.makeDirectoryAsync(coverDirectory, { intermediates: true });
  await FileSystem.copyAsync({ from: uri, to: coverDirectory + filename });
  return filename;
}

/** A cover or photo of the app as base64, or null when it is missing or bigger than `limit` bytes. */
export async function readCoverImage(filename, limit) {
  const info = await FileSystem.getInfoAsync(coverDirectory + filename).catch(() => null);
  if (!info?.exists || !info.size || info.size > limit) return null;
  const data = await FileSystem.readAsStringAsync(coverDirectory + filename, { encoding: 'base64' }).catch(() => null);
  // Some systems break the text into lines.
  return data ? data.replace(/\s+/g, '') : null;
}

/** Write an image of a backup under a name of its own, beside the ones already there. Returns its file name. */
export async function writeCoverImage(ownerId, data, extension) {
  const safeId = String(ownerId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'playlist';
  const filename = `${safeId}-${Date.now().toString(36)}r.${extension}`;
  await FileSystem.makeDirectoryAsync(coverDirectory, { intermediates: true });
  await FileSystem.writeAsStringAsync(coverDirectory + filename, data, { encoding: 'base64' });
  return filename;
}

export async function deletePlaylistCover(filename) {
  if (filename) await FileSystem.deleteAsync(coverDirectory + filename, { idempotent: true }).catch(() => {});
}

/** Bytes used by imported audio and playlist covers. */
export async function localStorageUsage() {
  let bytes = 0;
  for (const directory of [musicDirectory, coverDirectory]) {
    const info = await FileSystem.getInfoAsync(directory).catch(() => null);
    if (!info?.exists) continue;
    const names = await FileSystem.readDirectoryAsync(directory).catch(() => []);
    for (const name of names) {
      const file = await FileSystem.getInfoAsync(directory + name).catch(() => null);
      if (file?.exists && !file.isDirectory && Number.isFinite(file.size)) bytes += file.size;
    }
  }
  return bytes;
}

/** Delete every file of the listener: the imported music, the covers, the photo, and the copies of them in the cache. */
export async function deleteOwnFiles() {
  const cache = FileSystem.cacheDirectory;
  const names = cache ? await FileSystem.readDirectoryAsync(cache).catch(() => []) : [];
  const gone = [musicDirectory, coverDirectory, ...names.filter(name => leftovers.test(name)).map(name => cache + name)];
  await Promise.all(gone.map(uri => FileSystem.deleteAsync(uri, { idempotent: true })));
}

/** Delete an imported recording and the artwork extracted from it. Missing files are ignored. */
export async function deleteImportedFile(entry) {
  if (!entry?.filename || !ownFilename.test(entry.filename)) return;
  await FileSystem.deleteAsync(musicDirectory + entry.filename, { idempotent: true }).catch(() => {});
  if (entry.coverFormat) await FileSystem.deleteAsync(`${artworkDirectory}${entry.filename}.${entry.coverFormat}`, { idempotent: true }).catch(() => {});
}

/** Copy a photo chosen in the system picker to use as the profile picture. Returns its file name, or null if cancelled. */
export async function pickProfilePhoto() {
  return pickPlaylistCover('profile');
}

export const profilePhotoUri = playlistCoverUri;
export const deleteProfilePhoto = deletePlaylistCover;
