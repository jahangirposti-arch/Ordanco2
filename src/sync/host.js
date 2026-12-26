import { applyMerged, cleanDetails, cleanImport, cleanShared, detailsOf, sharedOf, travellingImport } from './merge.js';

/** What goes wrong in a way the other side has to know of. */
export const trouble = code => Object.assign(new Error(code), { code });

/**
 * The computer's side of the library: it gives it, and takes what the phone has made of the two. `shelf` is the library
 * (shelf.js).
 */
export function createHost(shelf) {
  // What each phone was given, to know what has changed here while it was putting the two together.
  const given = new Map();
  return {
    library({ device }) {
      const library = shelf.read();
      const shared = sharedOf(library);
      given.set(device, shared);
      return { shared, imports: library.imports.map(travellingImport) };
    },
    details({ ids }) {
      return { details: detailsOf(shelf.read(), Array.isArray(ids) ? ids : []) };
    },
    async save({ device, shared, details, gone }) {
      const before = given.get(device);
      if (!before) throw trouble('stale');
      const merged = cleanShared(shared);
      const songs = cleanDetails(details);
      const files = Array.isArray(gone) ? gone : [];
      await shelf.change(library => applyMerged(library, before, merged, { details: songs, gone: files }), songs);
      given.delete(device);
      return {};
    },
    /** A file that has just arrived takes its place in the library. */
    async adopt({ entry }) {
      const song = cleanImport(entry);
      if (!song) throw trouble('refused');
      await shelf.change(library => (library.imports.some(other => other.id === song.id) ? library : { ...library, imports: [...library.imports, song] }));
      return {};
    },
  };
}
