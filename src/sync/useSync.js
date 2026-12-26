import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomBytes } from 'expo-crypto';
import { createLibraryId } from '../library/createLibraryId.js';
import { createClient } from './client.js';
import { deviceFiles } from './deviceFiles.js';
import { createDeviceShelf, createSource } from './deviceShelf.js';
import { createSeal } from './seal.js';
import { createSyncer } from './syncer.js';

// "Borrar todos mis datos" takes these away with all the others (eraseData.js).
const keyOf = name => `ondarco.sync.${name}.v1`;
const agreed = ['link', 'base', 'files'];
const store = {
  get: async name => JSON.parse(await AsyncStorage.getItem(keyOf(name)) ?? 'null'),
  set: (name, value) => AsyncStorage.setItem(keyOf(name), JSON.stringify(value)),
  clear: () => AsyncStorage.multiRemove(agreed.map(keyOf)),
};
const deviceName = Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : Platform.constants?.Model ?? 'Android';
const connect = async link => createClient({ link, device: { id: link.id, name: deviceName }, seal: await createSeal(link.key), randomBytes: getRandomBytes });

function createPhone() {
  const shelf = createDeviceShelf();
  const status = createSource({ state: 'off', name: '', at: 0, step: null, trouble: '' });
  const syncer = createSyncer({ store, connect, shelf, files: deviceFiles, newToken: createLibraryId, tell: status.set });
  return {
    get: status.get, subscribe: status.subscribe,
    hold(library, setLibrary, onGone) {
      shelf.hold(library, setLibrary, onGone);
      syncer.noticed(library);
    },
    load: () => { syncer.load().catch(() => {}); },
    setActive: syncer.setActive, pair: syncer.pair, syncNow: syncer.syncNow, forget: syncer.forget, startOver: syncer.startOver,
  };
}

/**
 * The library in step with the one of Ondarco for Windows, whose code this phone has read (Ajustes, Sincronizar con el PC). On the
 * computer it is useSync.web.js. `onGone` hears of the files that were deleted there.
 */
export function useSync({ library, setLibrary, ready, cellular, onGone }) {
  const [sync] = useState(createPhone);
  useEffect(() => { if (ready) sync.hold(library, setLibrary, onGone); }, [library, onGone, ready, setLibrary, sync]);
  useEffect(() => { if (ready) sync.load(); }, [ready, sync]);
  useEffect(() => {
    // Over the mobile network the computer is not there, and looking for it would only wear the battery.
    const follow = state => sync.setActive(ready && !cellular && state !== 'background');
    follow(AppState.currentState);
    const subscription = AppState.addEventListener('change', follow);
    return () => {
      subscription.remove();
      sync.setActive(false);
    };
  }, [cellular, ready, sync]);
  return sync;
}
