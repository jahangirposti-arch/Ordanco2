import { remoteCatalogId } from '../catalog/remoteCatalog.js';

/** Whether a song sounds without internet: the files of the device and the recordings that come with the app. */
export function playsOffline(track) {
  return Boolean(track?.source) && !remoteCatalogId(track.id);
}
