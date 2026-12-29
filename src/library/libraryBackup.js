import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';
import { rememberYouTubeTracks } from '../catalog/providers/youtubeMusic.js';
import { isYouTubeRecording, youtubeVideoId } from '../services/youtubeData.js';
import { rememberMusicEntities } from './deviceLibrary.js';
import { imageLimit, imagesLimit, imagesOfBackup, libraryImages, libraryPictures, restorableImages, withRestoredImages } from './backupImages.js';
import { createLibraryBackup, restoreLibraryBackup, updatePreferences } from './listeningLibrary.js';
import { deletePlaylistCover, readCoverImage, writeCoverImage } from './musicFiles.js';

/**
 * The library as a file the listener keeps: on Android in a folder they choose, on iPhone through the share
 * sheet ("Guardar en Archivos", AirDrop…). Saving and restoring it never goes online. Returns how many pictures were
 * too big to go in it, or null when the listener cancels.
 */
export async function saveLibraryBackup(library) {
  const name = 'Ondarco-biblioteca-' + new Date().toISOString().slice(0, 10);
  const files = new Map();
  const names = libraryImages(library);
  let size = 0;
  for (const filename of names) {
    const data = await readCoverImage(filename, Math.min(imageLimit, imagesLimit - size));
    if (!data) continue;
    files.set(filename, data);
    size += data.length * .75;
  }
  const left = names.length - files.size;
  const text = JSON.stringify(createLibraryBackup(library, Date.now(), imagesOfBackup(library, files)));
  if (Platform.OS === 'android') {
    const access = FileSystem.StorageAccessFramework;
    const permission = await access.requestDirectoryPermissionsAsync();
    if (!permission.granted) return null;
    const uri = await access.createFileAsync(permission.directoryUri, name, 'application/json');
    await FileSystem.writeAsStringAsync(uri, text);
    return { left };
  }
  const uri = FileSystem.cacheDirectory + name + '.json';
  await FileSystem.writeAsStringAsync(uri, text);
  const result = await Share.share({ url: uri, title: name });
  return result.action === Share.dismissedAction ? null : { left };
}

/** Let the listener choose a backup file; returns its library and pictures, not in place yet, or null when they cancel. */
export async function pickLibraryBackup(current) {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  const file = picked.canceled ? null : picked.assets?.[0];
  if (!file) return null;
  const text = await FileSystem.readAsStringAsync(file.uri);
  const library = restoreLibraryBackup(current, text);
  const backup = JSON.parse(text);
  return { library, images: restorableImages(backup, library), createdAt: Date.parse(backup.createdAt) || 0 };
}

/**
 * Put a chosen backup in place of `current`: its pictures are written first, then the library, and only then are the
 * pictures nothing uses any more deleted. `missed` counts the pictures that could not be written.
 */
export async function finishRestore(current, { library, images, createdAt }, setLibrary) {
  const written = [];
  for (const { owner, extension, data } of images) {
    const filename = await writeCoverImage(owner ?? 'profile', data, extension).catch(() => null);
    if (filename) written.push({ owner, filename });
  }
  const restored = updatePreferences(withRestoredImages(library, written), { welcomed: true, lastBackupAt: createdAt });
  rememberDetails([...restored.onlineTracks, ...restored.history.map(entry => entry.track)]);
  setLibrary(() => restored);
  const used = new Set(libraryPictures(restored));
  for (const filename of libraryPictures(current)) if (!used.has(filename)) deletePlaylistCover(filename);
  return { restored, missed: images.length - written.length };
}

/** Put the details of songs that come from a backup, or from another device, in the catalog of this one, so nothing has to be looked up again. */
export function rememberDetails(songs) {
  const tracks = songs.filter(track => track?.title);
  rememberYouTubeTracks(tracks.filter(track => youtubeVideoId(track)));
  const recordings = tracks.filter(track => isYouTubeRecording(track));
  if (recordings.length) rememberMusicEntities(recordings).catch(() => {});
}
