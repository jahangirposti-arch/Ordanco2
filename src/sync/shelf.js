import { libraryPictures } from '../library/backupImages.js';

/**
 * The library as it is now, for what changes it from outside the screens: it knows when the change is written down, and
 * takes the files nothing uses any more off the device.
 * @typedef {import('../library/listeningLibrary.js').Library} Library
 * @param {{ save: (library: Library) => Promise<void>, remember?: (details: any[]) => void, deleteFile?: (entry: any) => unknown, deletePicture?: (name: string) => unknown }} device
 */
export function createShelf({ save, remember, deleteFile, deletePicture }) {
  /** @type {Library} */
  let library;
  /** @type {(update: (library: Library) => Library) => void} */
  let set = () => {};
  /** @type {(ids: string[]) => void} */
  let onGone = () => {};
  /** @type {WeakSet<Library>} */
  const own = new WeakSet();
  return {
    /** The library that is on the screen, with how it is changed there and who has to know of the files that go. */
    hold(next, setLibrary, forget) {
      library = next;
      set = setLibrary;
      onGone = forget ?? onGone;
    },
    read: () => library,
    /** Whether a library is the work of the other device, and not of the listener on this one. @param {Library} library */
    made: library => own.has(library),
    /** @param {(library: Library) => Library} update @param {any[]} [details] songs that have just been known */
    async change(update, details = []) {
      const before = library;
      const next = update(before);
      if (next === before) return before;
      library = next;
      own.add(next);
      if (details.length) remember?.(details);
      const kept = new Set(next.imports.map(entry => entry.id));
      const gone = before.imports.filter(entry => !kept.has(entry.id));
      if (gone.length) onGone(gone.map(entry => entry.id));
      // Something may have changed on the screen in the meantime: then the change is made on that.
      set(current => (current === before ? next : update(current)));
      await save(next);
      const pictures = new Set(libraryPictures(next));
      for (const entry of gone) await deleteFile?.(entry);
      for (const name of libraryPictures(before)) if (!pictures.has(name)) await deletePicture?.(name);
      return next;
    },
  };
}
