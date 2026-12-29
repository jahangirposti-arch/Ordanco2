import { useCallback, useMemo, useRef, useState } from 'react';
import { showAlert } from '../components/AppAlert.js';
import { selection } from '../components/haptics.js';
import { recordingIndex, sameRecording, uniqueRecordings } from '../playback/recordingIdentity.js';
import { isLibraryRecording, removeImportedTracks, toggleFollowedArtist, toggleSavedAlbum } from './listeningLibrary.js';
import { deleteImportedFile, deletePlaylistCover, importMusic, pickPlaylistCover, savePlaylistCoverImage } from './musicFiles.js';
import { createLibraryId } from './createLibraryId.js';
import { withoutRepeats } from './playlistDuplicates.js';
import { folderName, forgetPlaylist, placePlaylist } from './playlistFolders.js';
import { picturesOfList, withCover } from './playlistPictures.js';

function referencedTracks(library) {
  const ids = new Set([...library.saved, ...library.lists.flatMap(list => list.ids)]);
  return { ...library, onlineTracks: library.onlineTracks.filter(entry => ids.has(entry.id)) };
}

function rememberTrack(library, track) {
  if (!isLibraryRecording(track?.id)) return library;
  return { ...library, onlineTracks: [...library.onlineTracks.filter(entry => entry.id !== track.id), track] };
}

/** As rememberTrack for many: each takes its place among the songs already known, or goes to the end. */
function rememberTracks(library, tracks) {
  const known = new Set(library.onlineTracks.map(entry => entry.id));
  const fresh = new Map(tracks.filter(track => isLibraryRecording(track?.id) && !known.has(track.id)).map(track => [track.id, track]));
  return fresh.size ? { ...library, onlineTracks: [...library.onlineTracks, ...fresh.values()] } : library;
}

export function useLibraryActions({ setLibrary, tracksById, imports, editable, ready }) {
  const [importing, setImporting] = useState(false);
  const importInProgress = useRef(false);
  const trackFor = useCallback((library, id) => tracksById.get(id) ?? library.onlineTracks.find(track => track.id === id) ?? { id }, [tracksById]);

  const toggleSaved = useCallback(track => {
    if (!editable) return;
    selection();
    setLibrary(library => {
      const saved = library.saved.filter(id => !sameRecording(trackFor(library, id), track));
      if (saved.length !== library.saved.length) return referencedTracks({ ...library, saved });
      return rememberTrack({ ...library, saved: [...saved, track.id] }, track);
    });
  }, [editable, setLibrary, trackFor]);

  const toggleArtist = useCallback(artist => {
    if (editable) setLibrary(library => toggleFollowedArtist(library, artist));
  }, [editable, setLibrary]);

  const toggleAlbum = useCallback(album => {
    if (editable) setLibrary(library => toggleSavedAlbum(library, album));
  }, [editable, setLibrary]);

  /**
   * Music of the device into the library: the files `given`, or those that are picked now; into the playlist `listId` too. Gives how
   * many have come in, and how many were there already.
   */
  const addFiles = useCallback((given, listId) => {
    if (!ready || importInProgress.current) return Promise.resolve({ count: 0, repeated: 0 });
    importInProgress.current = true;
    setImporting(true);
    return importMusic(given, imports).then(({ added, repeated, failed }) => {
      const ids = [...new Set([...added, ...repeated].map(entry => entry.id))];
      if (added.length || (listId && ids.length)) setLibrary(library => ({ ...library, imports: added.length ? [...library.imports, ...added] : library.imports,
        lists: listId ? library.lists.map(list => (list.id === listId ? { ...list, ids: [...list.ids, ...ids.filter(id => !list.ids.includes(id))] } : list)) : library.lists }));
      if (failed) {
        showAlert('Importación incompleta', failed === 1
          ? 'No se pudo importar un archivo. Comprueba el formato y el espacio disponible.'
          : 'No se pudieron importar ' + failed + ' archivos. Comprueba el formato y el espacio disponible.');
      }
      return { count: added.length, repeated: repeated.length };
    }).catch(() => {
      showAlert('No se pudieron abrir los archivos', 'Vuelve a seleccionar tus archivos.');
      return { count: 0, repeated: 0 };
    }).finally(() => {
      importInProgress.current = false;
      setImporting(false);
    });
  }, [imports, ready, setLibrary]);
  const addMusic = useCallback(() => {
    addFiles().then(({ repeated }) => {
      if (repeated) showAlert('Ya estaba en tu biblioteca', repeated === 1 ? 'Ese archivo ya lo tenías: no se ha guardado otra vez.'
        : repeated + ' de esos archivos ya los tenías: no se han guardado otra vez.');
    });
  }, [addFiles]);

  /** A new playlist, with a song or none. `source` is where an imported one came from. */
  const createPlaylist = useCallback((name, track, source) => {
    const title = name.trim();
    if (!editable || !title) return null;
    const id = createLibraryId();
    const ids = track ? [track.id] : [];
    setLibrary(library => rememberTrack({ ...library, lists: [...library.lists, { id, title, ids, ...(source ? { source } : {}) }] }, track));
    return id;
  }, [editable, setLibrary]);

  /** A new playlist with these songs, in this order; songs from online catalogs keep their details. */
  const createPlaylistFrom = useCallback((name, tracks, source) => {
    const title = name.trim().slice(0, 60);
    if (!editable || !title || !tracks?.length) return null;
    const id = createLibraryId();
    const ids = [...new Set(tracks.map(track => track?.id).filter(Boolean))];
    setLibrary(library => rememberTracks({ ...library, lists: [...library.lists, { id, title, ids, ...(source ? { source } : {}) }] }, tracks));
    return id;
  }, [editable, setLibrary]);

  const renamePlaylist = useCallback((id, name) => {
    const title = name.trim();
    if (!editable || !title) return;
    setLibrary(library => ({ ...library, lists: library.lists.map(list => list.id === id ? { ...list, title } : list) }));
  }, [editable, setLibrary]);

  const deletePlaylist = useCallback(id => {
    if (!editable) return;
    setLibrary(library => {
      const list = library.lists.find(item => item.id === id);
      if (list) picturesOfList(list).forEach(deletePlaylistCover);
      return referencedTracks({ ...library, lists: library.lists.filter(item => item.id !== id), folders: forgetPlaylist(library.folders, id) });
    });
  }, [editable, setLibrary]);

  /** Changes what is given of a playlist. Without `letters` (null) its name is written in those that go with it. */
  const updatePlaylist = useCallback((id, { title, description, letters, sort, source }) => {
    if (!editable) return;
    setLibrary(library => ({ ...library, lists: library.lists.map(list => {
      if (list.id !== id) return list;
      const next = { ...list };
      if (typeof title === 'string' && title.trim()) next.title = title.trim().slice(0, 60);
      if (typeof description === 'string') {
        const text = description.trim().slice(0, 300);
        if (text) next.description = text;
        else delete next.description;
      }
      if (letters) next.letters = letters;
      else if (letters === null) delete next.letters;
      if (sort === 'added') delete next.sort;
      else if (sort) next.sort = sort;
      if (source) next.source = source;
      return next;
    }) }));
  }, [editable, setLibrary]);

  const duplicatePlaylist = useCallback(id => {
    if (!editable) return null;
    const copy = createLibraryId();
    setLibrary(library => {
      const list = library.lists.find(item => item.id === id);
      if (!list) return library;
      const { source: _source, ...rest } = withCover(list);
      return { ...library, lists: [...library.lists, { ...rest, id: copy, title: `${list.title} (copia)`.slice(0, 60), ids: [...list.ids] }] };
    });
    return copy;
  }, [editable, setLibrary]);

  const reorderPlaylist = useCallback((listId, trackId, index) => {
    if (!editable) return;
    setLibrary(library => ({ ...library, lists: library.lists.map(list => {
      if (list.id !== listId) return list;
      const from = list.ids.indexOf(trackId);
      if (from < 0 || !Number.isInteger(index)) return list;
      const ids = list.ids.slice();
      ids.splice(from, 1);
      ids.splice(Math.max(0, Math.min(ids.length, index)), 0, trackId);
      return { ...list, ids };
    }) }));
  }, [editable, setLibrary]);

  const chooseCover = useCallback(async id => {
    if (!editable) return false;
    const filename = await pickPlaylistCover(id);
    if (!filename) return false;
    setLibrary(library => ({ ...library, lists: library.lists.map(list => {
      if (list.id !== id) return list;
      picturesOfList(list).forEach(deletePlaylistCover);
      return withCover(list, filename);
    }) }));
    return true;
  }, [editable, setLibrary]);

  /** An image file, designed in the app or already chosen, becomes the playlist's own cover; the one it had is deleted. `bare` is the file of the same cover without its words. */
  const applyCover = useCallback(async (id, uri, extension, bare) => {
    if (!editable || !uri) return false;
    const filename = await savePlaylistCoverImage(id, uri, extension);
    const scene = bare ? await savePlaylistCoverImage(id, bare, undefined, 's').catch(() => null) : null;
    setLibrary(library => ({ ...library, lists: library.lists.map(list => {
      if (list.id !== id) return list;
      picturesOfList(list).forEach(deletePlaylistCover);
      return withCover(list, filename, scene);
    }) }));
    return true;
  }, [editable, setLibrary]);

  /** Remove imported files from the library first, then delete them from the device. */
  const removeImports = useCallback(async entries => {
    if (!editable || !entries?.length) return;
    setLibrary(library => removeImportedTracks(library, entries.map(entry => entry.id)));
    for (const entry of entries) await deleteImportedFile(entry);
  }, [editable, setLibrary]);

  const removeCover = useCallback(id => {
    if (!editable) return;
    setLibrary(library => ({ ...library, lists: library.lists.map(list => {
      if (list.id !== id || !list.cover) return list;
      picturesOfList(list).forEach(deletePlaylistCover);
      return withCover(list);
    }) }));
  }, [editable, setLibrary]);

  const changeMembership = useCallback((listId, track, include) => {
    if (!editable) return;
    setLibrary(library => {
      const list = library.lists.find(item => item.id === listId);
      if (!list) return library;
      const remaining = list.ids.filter(id => !sameRecording(trackFor(library, id), track));
      const contains = remaining.length < list.ids.length;
      if (include === contains) return library;
      const ids = include ? [...list.ids, track.id] : remaining;
      const updated = { ...library, lists: library.lists.map(item => item.id === listId ? { ...item, ids } : item) };
      return include ? rememberTrack(updated, track) : referencedTracks(updated);
    });
  }, [editable, setLibrary, trackFor]);

  /** Several songs into a playlist, after those it has; the ones it already has stay where they are. */
  const addTracks = useCallback((listId, tracks) => {
    if (!editable || !tracks.length) return;
    setLibrary(library => {
      const list = library.lists.find(item => item.id === listId);
      if (!list) return library;
      const index = recordingIndex(list.ids.map(id => trackFor(library, id)));
      const fresh = uniqueRecordings(tracks).filter(track => !index.find(track));
      if (!fresh.length) return library;
      const ids = [...list.ids, ...fresh.map(track => track.id)];
      return rememberTracks({ ...library, lists: library.lists.map(item => item.id === listId ? { ...item, ids } : item) }, fresh);
    });
  }, [editable, setLibrary, trackFor]);

  /** Several songs out of a playlist. */
  const removeTracks = useCallback((listId, tracks) => {
    if (!editable || !tracks.length) return;
    setLibrary(library => {
      const chosen = recordingIndex(tracks);
      return referencedTracks({ ...library, lists: library.lists.map(list => list.id === listId
        ? { ...list, ids: list.ids.filter(id => !chosen.find(trackFor(library, id))) } : list) });
    });
  }, [editable, setLibrary, trackFor]);

  /** Undoes removeTracks: the playlist as it was (`ids`), before whatever has been added to it since. */
  const restoreTracks = useCallback((listId, ids, tracks) => {
    if (!editable) return;
    setLibrary(library => rememberTracks({ ...library, lists: library.lists.map(list => list.id === listId
      ? { ...list, ids: [...new Set([...ids, ...list.ids])] } : list) }, tracks));
  }, [editable, setLibrary]);

  /** The playlist without its repeated songs (playlistDuplicates.js). */
  const removeRepeats = useCallback(listId => {
    if (!editable) return;
    setLibrary(library => {
      const list = library.lists.find(item => item.id === listId);
      const ids = list ? withoutRepeats(list.ids, id => trackFor(library, id)) : null;
      return !ids || ids === list.ids ? library
        : referencedTracks({ ...library, lists: library.lists.map(item => item.id === listId ? { ...item, ids } : item) });
    });
  }, [editable, setLibrary, trackFor]);

  /** Undoes removeRepeats: the playlist's songs exactly as they were. */
  const setPlaylistSongs = useCallback((listId, ids, tracks = []) => {
    if (!editable) return;
    setLibrary(library => rememberTracks({ ...library, lists: library.lists.map(list => list.id === listId ? { ...list, ids: [...ids] } : list) }, tracks));
  }, [editable, setLibrary]);

  /** A folder of playlists ("Gimnasio", "Viajes"), with the ones given. */
  const createFolder = useCallback((name, playlistIds = []) => {
    const title = folderName(name);
    if (!editable || !title) return null;
    const id = createLibraryId();
    setLibrary(library => ({
      ...library,
      folders: playlistIds.reduce((folders, playlistId) => placePlaylist(folders, playlistId, id), [...library.folders, { id, title, ids: [] }]),
    }));
    return id;
  }, [editable, setLibrary]);

  const renameFolder = useCallback((id, name) => {
    const title = folderName(name);
    if (!editable || !title) return;
    setLibrary(library => ({ ...library, folders: library.folders.map(folder => folder.id === id ? { ...folder, title } : folder) }));
  }, [editable, setLibrary]);

  /** The folder goes; its playlists stay, out of any folder. */
  const deleteFolder = useCallback(id => {
    if (!editable) return;
    setLibrary(library => ({ ...library, folders: library.folders.filter(folder => folder.id !== id) }));
  }, [editable, setLibrary]);

  /** A playlist into a folder, or out of the one it is in with `folderId` null. */
  const moveToFolder = useCallback((playlistId, folderId) => {
    if (!editable) return;
    setLibrary(library => {
      const folders = placePlaylist(library.folders, playlistId, folderId);
      return folders === library.folders ? library : { ...library, folders };
    });
  }, [editable, setLibrary]);

  /** Several songs into, or out of, the favourites. */
  const saveTracks = useCallback((tracks, include) => {
    if (!editable || !tracks.length) return;
    setLibrary(library => {
      const chosen = recordingIndex(tracks);
      if (!include) return referencedTracks({ ...library, saved: library.saved.filter(id => !chosen.find(trackFor(library, id))) });
      const index = recordingIndex(library.saved.map(id => trackFor(library, id)));
      const fresh = uniqueRecordings(tracks).filter(track => !index.find(track));
      return fresh.length ? rememberTracks({ ...library, saved: [...library.saved, ...fresh.map(track => track.id)] }, fresh) : library;
    });
  }, [editable, setLibrary, trackFor]);

  return useMemo(() => ({
    editable, canImport: ready, tracksById, importing, addMusic, addFiles, toggleSaved, toggleArtist, toggleAlbum,
    createPlaylist, createPlaylistFrom, renamePlaylist, deletePlaylist, changeMembership, updatePlaylist, duplicatePlaylist, reorderPlaylist,
    chooseCover, applyCover, removeCover, removeImports, addTracks, removeTracks, restoreTracks, saveTracks, removeRepeats, setPlaylistSongs,
    createFolder, renameFolder, deleteFolder, moveToFolder,
  }), [editable, ready, tracksById, importing, addMusic, addFiles, toggleSaved, toggleArtist, toggleAlbum,
    createPlaylist, createPlaylistFrom, renamePlaylist, deletePlaylist, changeMembership, updatePlaylist, duplicatePlaylist, reorderPlaylist,
    chooseCover, applyCover, removeCover, removeImports, addTracks, removeTracks, restoreTracks, saveTracks, removeRepeats, setPlaylistSongs,
    createFolder, renameFolder, deleteFolder, moveToFolder]);
}
