import { windows } from './windows.js';

/** AsyncStorage, on Windows: in a database beside the library's, without the limit of size of the storage of a page. */
const { storage } = windows;
const AsyncStorage = {
  getItem: key => storage.get(key),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.remove(key),
  getAllKeys: () => storage.keys(),
  multiRemove: async keys => { await Promise.all(keys.map(storage.remove)); },
};
export default AsyncStorage;
