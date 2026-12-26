import { lastAddedFirst } from '../library/librarySort.js';

const songs = count => `${count} ${count === 1 ? 'canción' : 'canciones'}`;
const isPlaylist = item => item.kind === 'playlist' || item.id.startsWith('VL');

/**
 * What there is in the library, for the side of the window: what is pinned first, then the folders, the playlists, the albums and the
 * artists. `open` are the folders whose playlists are seen under them. To look for something in it there is the field over the page.
 * @param {any} library @param {Set<string>} [open]
 */
export function libraryRows(library, open = new Set()) {
  const { pinned = [] } = library.preferences;
  const byId = new Map(library.lists.map(list => [list.id, list]));
  const listRow = (item, inside = false) => ({ type: 'playlist', item, title: item.title, detail: songs(item.ids.length), inside });
  const filed = new Set(library.folders.flatMap(folder => folder.ids));
  const rows = [
    ...lastAddedFirst(library.folders).map(item => ({ type: 'folder', item, title: item.title, detail: `Carpeta · ${item.ids.length}`, open: open.has(item.id) })),
    ...lastAddedFirst(library.lists.filter(item => !filed.has(item.id))).map(item => listRow(item)),
    ...library.savedAlbums.filter(item => item.title && isPlaylist(item)).map(item => ({ type: 'album', item, title: item.title, detail: 'Playlist' })),
    ...library.savedAlbums.filter(item => item.title && !isPlaylist(item)).map(item => ({ type: 'album', item, title: item.title, detail: ['Álbum', item.artist].filter(Boolean).join(' · ') })),
    ...library.followedArtists.filter(item => item.name).map(item => ({ type: 'artist', item, title: item.name, detail: 'Artista' })),
  ];
  const place = row => { const at = pinned.indexOf(row.item.id); return at < 0 ? Infinity : at; };
  return rows.map((row, at) => ({ row, at, pin: place(row) })).sort((a, b) => (a.pin === b.pin ? a.at - b.at : a.pin - b.pin))
    .flatMap(({ row, pin }) => {
      const shown = { ...row, pinned: pin < Infinity };
      if (row.type !== 'folder' || !row.open) return [shown];
      return [shown, ...row.item.ids.map(id => byId.get(id)).filter(Boolean).map(item => ({ ...listRow(item, true), pinned: false }))];
    });
}
