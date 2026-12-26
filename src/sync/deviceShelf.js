import { saveDeviceLibrary } from '../library/deviceLibrary.js';
import { rememberDetails } from '../library/libraryBackup.js';
import { deleteImportedFile, deletePlaylistCover } from '../library/musicFiles.js';
import { createShelf } from './shelf.js';

/** The library of this device, for the other one. */
export const createDeviceShelf = () => createShelf({ save: saveDeviceLibrary, remember: rememberDetails, deleteFile: deleteImportedFile, deletePicture: deletePlaylistCover });

/** Something that changes and is heard of from outside the screens: only the page that shows it is drawn again. */
export function createSource(value) {
  const listeners = new Set();
  return {
    get: () => value,
    set(next) {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
