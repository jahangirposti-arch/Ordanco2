/** @typedef {{ id: string, title: string, ids: string[] }} PlaylistFolder */

/** @param {unknown} value */
const name = value => typeof value === 'string' ? value.trim().slice(0, 60) : '';

/**
 * The folders of playlists as stored, kept to what Ondarco understands: a name and the playlists it holds, each in one
 * folder at most and only while it exists.
 * @param {unknown} raw @param {string[]} playlistIds
 * @returns {PlaylistFolder[]}
 */
export function normalizeFolders(raw, playlistIds) {
  if (!Array.isArray(raw)) return [];
  const known = new Set(playlistIds);
  const placed = new Set();
  /** @type {PlaylistFolder[]} */
  const folders = [];
  for (const folder of raw) {
    const title = name(folder?.title);
    if (typeof folder?.id !== 'string' || !folder.id || !title || folders.some(other => other.id === folder.id)) continue;
    /** @type {string[]} */
    const ids = (Array.isArray(folder.ids) ? folder.ids : []).filter(/** @param {unknown} id */ id => typeof id === 'string' && known.has(id) && !placed.has(id));
    ids.forEach(id => placed.add(id));
    folders.push({ id: folder.id, title, ids });
  }
  return folders;
}

/** The folder a playlist is in, if any. @param {PlaylistFolder[]} folders @param {string} playlistId */
export function folderOf(folders, playlistId) {
  return folders.find(folder => folder.ids.includes(playlistId)) ?? null;
}

/**
 * A playlist moved into a folder (at its end), or out of every folder with `folderId` null.
 * @param {PlaylistFolder[]} folders @param {string} playlistId @param {string | null} folderId
 */
export function placePlaylist(folders, playlistId, folderId) {
  if (folderOf(folders, playlistId)?.id === (folderId ?? undefined)) return folders;
  return folders.map(folder => {
    const ids = folder.ids.filter(id => id !== playlistId);
    if (folder.id === folderId) ids.push(playlistId);
    return ids.length === folder.ids.length && folder.id !== folderId ? folder : { ...folder, ids };
  });
}

/** Without a playlist that no longer exists. @param {PlaylistFolder[]} folders @param {string} playlistId */
export function forgetPlaylist(folders, playlistId) {
  return folders.some(folder => folder.ids.includes(playlistId)) ? placePlaylist(folders, playlistId, null) : folders;
}

export const folderName = name;
