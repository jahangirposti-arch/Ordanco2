import { File, FileMode } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { trouble } from './host.js';

const folders = { music: FileSystem.documentDirectory + 'music/', cover: FileSystem.documentDirectory + 'covers/' };
// What the phone needs for itself.
const spare = 80 * 1024 * 1024;

const sizeOf = async uri => {
  const info = await FileSystem.getInfoAsync(uri).catch(() => null);
  return info?.exists && !info.isDirectory ? info.size ?? 0 : null;
};

/** The music files and the covers of the phone, by parts: a whole song at once would fill the memory. */
export const deviceFiles = {
  has: async (kind, name) => Boolean(await sizeOf(folders[kind] + name)),
  async room(size) {
    const free = await FileSystem.getFreeDiskStorageAsync().catch(() => Infinity);
    if (free < size + spare) throw trouble('space');
  },
  async reader(kind, name) {
    const uri = folders[kind] + name;
    const size = await sizeOf(uri);
    if (!size) return null;
    const handle = new File(uri).open(FileMode.ReadOnly);
    return {
      size,
      read(at, length) {
        handle.offset = at;
        return handle.readBytes(length);
      },
      close: async () => handle.close(),
    };
  },
  /** Written beside its place, and put there once it is whole. */
  async writer(kind, name) {
    const uri = folders[kind] + name;
    const part = uri + '.part';
    await FileSystem.makeDirectoryAsync(folders[kind], { intermediates: true });
    const at = await sizeOf(part);
    if (at === null) new File(part).create();
    const handle = new File(part).open(FileMode.ReadWrite);
    return {
      at: at ?? 0,
      async write(bytes, place) {
        handle.offset = place;
        await handle.writeBytes(bytes);
      },
      close: async () => handle.close(),
      async drop() {
        handle.close();
        await FileSystem.deleteAsync(part, { idempotent: true });
      },
      async finish() {
        handle.close();
        await FileSystem.deleteAsync(uri, { idempotent: true });
        await FileSystem.moveAsync({ from: part, to: uri });
      },
    };
  },
};
