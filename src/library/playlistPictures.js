/**
 * The pictures of a playlist that has a cover of its own: the cover (`cover`) and, when it was designed in the app with words on
 * it, the same one without them (`scene`), for the head of its page, where the name is written already. Both are names of files.
 * @typedef {import('./listeningLibrary.js').Playlist} Playlist
 */

/** @param {Playlist} list @returns {string[]} */
export const picturesOfList = ({ cover, scene }) => /** @type {string[]} */ ([cover, scene].filter(Boolean));

/** The playlist with another cover, or with none. @param {Playlist} list @param {string} [cover] @param {string | null} [scene] @returns {Playlist} */
export function withCover(list, cover, scene) {
  const { cover: _cover, scene: _scene, ...rest } = list;
  if (!cover) return rest;
  return scene ? { ...rest, cover, scene } : { ...rest, cover };
}

/** The playlist as the head of its page shows it. @param {Playlist} list @returns {Playlist} */
export const withoutWords = list => (list.scene ? withCover(list, list.scene) : list);
