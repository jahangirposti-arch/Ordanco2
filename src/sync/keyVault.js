import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';

/**
 * Where this phone keeps the key it shares with its computer: the keychain of iOS, or a file that only the Keystore of this Android can
 * open (expo-secure-store). It is not in the backups of the system, so a phone restored from one has to read a code again.
 *
 * An app that was built before it had this keeps the key with the rest of its data, as it did, and it is taken from there the first time
 * it can be. Until it has been read again from its new place it is not taken away from the old one: a phone never loses its computer for
 * having it better kept.
 */
const secure = requireOptionalNativeModule('ExpoSecureStore');
const safeName = 'ondarco.sync.key';
const openName = 'ondarco.sync.key.v1';
// A headset can open the app with the phone locked; what is never needed is to read it before the phone is unlocked for the first time.
const options = secure?.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY ? { keychainAccessible: secure.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY } : {};

export const keyVault = {
  /** @returns {Promise<string | null>} */
  async get() {
    const key = secure ? await secure.getValueWithKeyAsync(safeName, options).catch(() => null) : null;
    if (key) return key;
    const open = await AsyncStorage.getItem(openName);
    if (open && secure) await keyVault.set(open).catch(() => {});
    return open;
  },
  /** Fails when it could not be kept. It is never left in sight instead. @param {string} key */
  async set(key) {
    if (!secure) {
      await AsyncStorage.setItem(openName, key);
      return;
    }
    await secure.setValueWithKeyAsync(key, safeName, options);
    // There are Androids whose Keystore takes it and does not give it back.
    if (await secure.getValueWithKeyAsync(safeName, options) !== key) throw new Error('The key was not kept.');
    await AsyncStorage.removeItem(openName);
  },
  async clear() {
    await Promise.all([secure?.deleteValueWithKeyAsync(safeName, options), AsyncStorage.removeItem(openName)]);
  },
};
