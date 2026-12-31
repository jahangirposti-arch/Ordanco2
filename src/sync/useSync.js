import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomBytes } from 'expo-crypto';
import { createLibraryId } from '../library/createLibraryId.js';
import { clashNotice } from './clash.js';
import { createClient } from './client.js';
import { deviceFiles } from './deviceFiles.js';
import { createDeviceShelf, createSource } from './deviceShelf.js';
import { keyVault } from './keyVault.js';
import { createSeal } from './seal.js';
import { createSyncer } from './syncer.js';

// "Borrar todos mis datos" takes these away with all the others (eraseData.js).
const keyOf = name => `ondarco.sync.${name}.v1`;
const agreed = ['link', 'base', 'files'];
const store = {
  get: async name => (name === 'key' ? keyVault.get() : JSON.parse(await AsyncStorage.getItem(keyOf(name)) ?? 'null')),
  set: (name, value) => (name === 'key' ? keyVault.set(value) : AsyncStorage.setItem(keyOf(name), JSON.stringify(value))),
  clear: async () => { await Promise.all([AsyncStorage.multiRemove(agreed.map(keyOf)), keyVault.clear()]); },
};
const deviceName = Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : Platform.constants?.Model ?? 'Android';
const connect = async (link, takeKey) => createClient({
  link, device: { id: link.id, name: deviceName }, seal: await createSeal(link.key), randomBytes: getRandomBytes,
  async renew(key) {
    const seal = await createSeal(key);
    await takeKey(key);
    return seal;
  },
});

// Why the code of another computer came to nothing, for a phone that goes on with the one it had.
const refusals = { old: 'Ese código ya no vale.', unseen: 'No se encontró ese PC.', vault: 'Este móvil no ha podido guardar la llave de ese PC.' };

function createPhone() {
  const shelf = createDeviceShelf();
  const status = createSource({ state: 'off', name: '', at: 0, step: null, trouble: '', clashes: [] });
  let say = null;
  const syncer = createSyncer({ store, connect, shelf, files: deviceFiles, newToken: createLibraryId, tell: status.set, onClashes: clashes => say?.(clashNotice(clashes)),
    onKept: why => say?.(`${refusals[why]} Sigue unido a «${status.get().name}».`) });
  return {
    get: status.get, subscribe: status.subscribe,
    hold(library, setLibrary, onGone, onNotice) {
      shelf.hold(library, setLibrary, onGone);
      say = onNotice;
      syncer.noticed(library);
    },
    load: () => { syncer.load().catch(() => {}); },
    setActive: syncer.setActive, pair: syncer.pair, cancel: syncer.cancel, syncNow: syncer.syncNow, forget: syncer.forget, startOver: syncer.startOver, readClashes: syncer.readClashes,
  };
}

/**
 * The library in step with the one of Ondarco for Windows, whose code this phone has read (Ajustes, Sincronizar con el PC). On the
 * computer it is useSync.web.js. `onGone` hears of the files that were deleted there, and `onNotice` of what the listener should know.
 */
export function useSync({ library, setLibrary, ready, cellular, onGone, onNotice }) {
  const [sync] = useState(createPhone);
  useEffect(() => { if (ready) sync.hold(library, setLibrary, onGone, onNotice); }, [library, onGone, onNotice, ready, setLibrary, sync]);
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
