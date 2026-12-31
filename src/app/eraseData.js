import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { forgetYouTubeTracks } from '../catalog/providers/youtubeMusic.js';
import { clearDeviceCatalogCache, saveDeviceLibrary } from '../library/deviceLibrary.js';
import { initialLibrary } from '../library/listeningLibrary.js';
import { deleteOwnFiles } from '../library/musicFiles.js';
import { clearMusicBrainzCache } from '../services/musicBrainzService.js';
import { forgetYouTubeSession, startYouTubeSession } from '../services/youtubeSession.js';
import { keyVault } from '../sync/keyVault.js';

// Every name the app has given to what it keeps in the device's storage, since its first version.
const ownKey = /^(?:folio|velason|ondarco)[.-]/;

/**
 * "Borrar todos mis datos": leaves on the device what a new installation has. The library, the history and the settings; the
 * imported music, the covers and the photo; what the catalogues answered, the pictures, and who the app is for YouTube.
 *
 * One part that fails does not stop the others. Returns whether everything was erased: if not, it can be asked again.
 * @param {import('@tanstack/react-query').QueryClient} queryClient @returns {Promise<boolean>}
 */
export async function eraseDeviceData(queryClient) {
  // What is in memory goes first, so that nothing that was waiting to be saved is written again afterwards.
  forgetYouTubeSession();
  forgetYouTubeTracks();
  clearMusicBrainzCache();
  await queryClient.cancelQueries();
  queryClient.clear();
  const parts = await Promise.allSettled([
    // The songs the catalogue remembers are only let go once no list of the library has them.
    saveDeviceLibrary(initialLibrary).then(() => clearDeviceCatalogCache()),
    AsyncStorage.getAllKeys().then(keys => AsyncStorage.multiRemove(keys.filter(key => ownKey.test(key)))),
    // The only thing that is not with the rest: the key shared with the computer.
    keyVault.clear(),
    deleteOwnFiles(),
    Image.clearMemoryCache(),
    Image.clearDiskCache(),
  ]);
  await startYouTubeSession();
  return parts.every(part => part.status === 'fulfilled');
}
