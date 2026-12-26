import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { collectionSongs } from '../catalog/collectionSongs.js';
import { catalogQuery } from '../catalog/useCatalogResults.js';
import { showAlert } from '../components/AppAlert.js';
import { showMenu } from '../components/GlassMenu.js';
import { selection, success } from '../components/haptics.js';
import { isArtistEntry } from '../components/MusicShelves.js';
import { shareMessage } from '../library/playlistText.js';
import { musicBrainzLinks } from '../services/musicBrainzService.js';

const preparing = 'Preparando las canciones…';
// Songs that arrive sooner than this are not worth a notice.
const patience = 450;

/** A playlist of the listener's, which is a list of ids. */
const isOwnPlaylist = entry => Array.isArray(entry?.ids);
/** A mix of the app's, or an album made of files of the device: it carries its songs. */
const carriesSongs = entry => Boolean(entry?.tracks?.length);

/** Where an entry can be seen by someone else. */
function linkOf(entry) {
  if (entry.kind === 'mb-album') return musicBrainzLinks.releaseGroup(entry.mbid);
  if (entry.kind === 'mb-artist') return musicBrainzLinks.artist(entry.mbid);
  return entry.audiusUrl ?? entry.creditUrl ?? entry.youtubeUrl;
}

/** The catalogue an artist is from. */
const catalogOf = artist => artist.providerId ?? (/^UC[\w-]{10,}$/.test(artist.id) ? 'youtube' : 'audius');

/** The songs of an artist that are listened to the most. */
async function artistSongs(artist, queryClient) {
  if (artist.tracks?.length) return artist.tracks;
  const { pages } = await queryClient.fetchInfiniteQuery(catalogQuery({ providerId: catalogOf(artist), mode: 'creator', entityId: artist.id }));
  return pages.flatMap(found => found.tracks ?? []);
}

/**
 * The menus of everything that has a cover: songs, playlists, albums, mixes and artists. One place decides what each one
 * offers, so that it is the same in Home, Search, Library and the pages. What a menu does is said by the page's notice, with
 * a way back where there is one.
 *
 * `showEntryMenu(entry, context)` takes any of them. On the page of an entry (`page`) its own buttons already play it, and
 * the menu has the rest; `songs` are the ones it shows, `sheet` what its sheet of options can do there, and `more` the
 * options that only that page has.
 */
export function useEntryMenus({ library, actions, savedIndex, setPreference, onFeedback, queueSong, saveSong, enqueueAll, play, shufflePlay, playRadio,
  shareText, showDialog, openCreator }) {
  const queryClient = useQueryClient();
  const { editable, tracksById } = actions;
  const { savedAlbums, followedArtists } = library;
  const { pinned } = library.preferences;

  /** The songs of an entry, given to `then`: asked for if its page has not been open. */
  const withSongs = useCallback((find, then) => {
    const waiting = setTimeout(() => onFeedback(preparing), patience);
    find().then(songs => {
      onFeedback(current => (current === preparing ? '' : current));
      if (songs.length) then(songs);
      else onFeedback('Aún no tiene canciones que puedan sonar.');
    }).catch(() => onFeedback('No se pudieron cargar sus canciones. Comprueba tu conexión.')).finally(() => clearTimeout(waiting));
  }, [onFeedback]);

  const pinItem = useCallback(entry => {
    const isPinned = pinned.includes(entry.id);
    return { icon: isPinned ? 'pin' : 'pin-outline', label: isPinned ? 'Dejar de fijar' : 'Fijar arriba', active: isPinned, disabled: !editable,
      hint: 'En tu biblioteca y en Inicio', onPress: () => {
        selection();
        setPreference({ pinned: isPinned ? pinned.filter(id => id !== entry.id) : [entry.id, ...pinned] });
        onFeedback(isPinned ? `«${entry.title ?? entry.name}» ya no está fijada.` : `«${entry.title ?? entry.name}» está arriba en tu biblioteca.`);
      } };
  }, [editable, onFeedback, pinned, setPreference]);

  const showSongMenu = useCallback((track, { canPick = false, list } = {}) => {
    const saved = Boolean(savedIndex.find(track));
    const link = linkOf(track);
    showMenu(`Opciones de ${track.title}`, [
      { icon: 'return-down-forward', label: 'A continuación', hint: 'Suena después de esta canción', onPress: () => queueSong(track, true) },
      { icon: 'list', label: 'Añadir a la cola', onPress: () => queueSong(track, false) },
      { icon: 'add-circle-outline', label: 'Añadir a una playlist', disabled: !editable, onPress: () => showDialog('add', { track, direct: true }) },
      { icon: saved ? 'heart' : 'heart-outline', label: saved ? 'Quitar de favoritos' : 'Añadir a favoritos', active: saved, disabled: !editable,
        onPress: () => saveSong(track) },
      list && { icon: 'remove-circle-outline', label: 'Quitar de la playlist', disabled: !editable, onPress: () => {
        actions.removeTracks(list.id, [track]);
        onFeedback({ text: `Fuera de «${list.title}».`, action: 'Deshacer', onAction: () => {
          actions.restoreTracks(list.id, list.ids, [track]);
          onFeedback('');
        } });
      } },
      link && { icon: 'share-outline', label: 'Compartir', onPress: () => shareText(`${track.title} — ${track.artist ?? ''}\n${link}`, track.title) },
      { icon: 'ellipsis-horizontal', label: 'Más opciones', onPress: () => showDialog('actions', { track, canPick }) },
    ]);
  }, [actions, editable, onFeedback, queueSong, savedIndex, saveSong, shareText, showDialog]);

  /** What the sheet of a playlist can do from anywhere; its page adds what needs its songs in sight. */
  const playlistSheet = useCallback(list => ({
    playlistId: list.id,
    onShare: () => shareText(shareMessage(list.title, list.ids.map(id => tracksById.get(id)).filter(entry => entry?.title), list.description), list.title),
    onEnqueue: () => withSongs(async () => collectionSongs(list, { queryClient, tracksById }), enqueueAll),
    onDuplicate: () => { if (actions.duplicatePlaylist(list.id)) onFeedback('Playlist duplicada.'); },
    onMoved: folder => onFeedback(folder ? `«${list.title}» está ahora en «${folder.title}».` : `«${list.title}» ya no está en ninguna carpeta.`),
    // iOS cannot present an alert while the sheet is still closing.
    onDelete: () => setTimeout(() => showAlert('¿Eliminar la playlist?', `«${list.title}» se eliminará de este dispositivo.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => actions.deletePlaylist(list.id) },
    ]), Platform.OS === 'ios' ? 400 : 0),
    onCover: () => actions.chooseCover(list.id).catch(() => onFeedback('No se pudo usar esa imagen.')),
    onRemoveCover: list.cover ? () => actions.removeCover(list.id) : null,
    onCoverDesigned: () => onFeedback('Portada guardada.'),
  }), [actions, enqueueAll, onFeedback, queryClient, shareText, tracksById, withSongs]);

  /** What the sheet of a folder is opened with. Its playlists stay in the library, so `onDeleted` is only for its own page. */
  const folderSheet = useCallback((folder, onDeleted) => ({
    folderId: folder.id,
    onDelete: () => setTimeout(() => showAlert('¿Eliminar la carpeta?', `Las playlists de «${folder.title}» se quedan en tu biblioteca.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => { actions.deleteFolder(folder.id); onDeleted?.(); } },
    ]), Platform.OS === 'ios' ? 400 : 0),
  }), [actions]);

  /** A mix as a playlist of the listener's, which no longer changes. Gives its id. */
  const saveMix = useCallback(entry => {
    const id = actions.createPlaylistFrom(entry.title, entry.tracks);
    if (!id) return null;
    success();
    onFeedback(`«${entry.title}» está ahora entre tus playlists.`);
    return id;
  }, [actions, onFeedback]);

  const showCollectionMenu = useCallback((entry, { page = false, songs, sheet, more = [] } = {}) => {
    const own = isOwnPlaylist(entry);
    const mix = !own && carriesSongs(entry);
    const saved = savedAlbums.some(item => item.id === entry.id);
    const savable = !own && !mix && (entry.kind === 'mb-album' || entry.providerId === 'youtube' || saved || (entry.kind === 'album' && (entry.providerId ?? 'audius') === 'audius'));
    const find = async () => (songs?.length ? songs : collectionSongs(entry, { queryClient, tracksById }));
    const link = linkOf(entry);
    const menu = playlistSheet(entry.ids ? entry : { ...entry, ids: [] });
    showMenu(`Opciones de ${entry.title}`, [
      !page && { icon: 'play', label: 'Reproducir', onPress: () => withSongs(find, found => play(found[0], found)) },
      !page && { icon: 'shuffle', label: 'Aleatorio', onPress: () => withSongs(find, shufflePlay) },
      { icon: 'list', label: 'Añadir a la cola', onPress: () => withSongs(find, enqueueAll) },
      ...more,
      savable && !page && { icon: saved ? 'checkmark-circle' : 'add-circle-outline', label: saved ? 'Quitar de tu biblioteca' : 'Guardar en tu biblioteca', active: saved,
        disabled: !editable, onPress: () => { actions.toggleAlbum(entry); success(); onFeedback(saved ? 'Fuera de tu biblioteca.' : 'Guardado en tu biblioteca.'); } },
      mix && !page && { icon: 'add-circle-outline', label: 'Guardar como playlist', disabled: !editable, onPress: () => saveMix(entry) },
      (own || saved) && pinItem(entry),
      own ? { icon: 'share-outline', label: 'Compartir', disabled: !entry.ids.length, onPress: () => showDialog('share', { playlistId: entry.id, onText: menu.onShare }) }
        : link && { icon: 'share-outline', label: 'Compartir', onPress: () => shareText([[entry.title, entry.artist].filter(Boolean).join(' — '), link].join('\n'), entry.title) },
      page && !own && entry.creatorId && openCreator && { icon: 'person-outline', label: 'Ir al artista', onPress: () => openCreator({
        id: entry.creatorId, name: entry.artist, providerId: entry.providerId ?? 'audius' }) },
      own && { icon: 'ellipsis-horizontal', label: 'Más opciones', onPress: () => showDialog('playlist', { ...menu, ...sheet }) },
    ]);
  }, [actions, editable, enqueueAll, onFeedback, openCreator, pinItem, play, playlistSheet, queryClient, savedAlbums, saveMix, shareText, showDialog, shufflePlay,
    tracksById, withSongs]);

  const showArtistMenu = useCallback((artist, { page = false, songs, more = [] } = {}) => {
    const followed = followedArtists.some(item => item.id === artist.id);
    const providerId = catalogOf(artist);
    const catalog = artist.kind !== 'mb-artist';
    const link = linkOf(artist);
    const find = async () => songs?.length ? songs : artistSongs(artist, queryClient);
    showMenu(`Opciones de ${artist.name}`, [
      catalog && !page && { icon: 'play', label: 'Reproducir', hint: 'Sus canciones más escuchadas', onPress: () => withSongs(find, found => play(found[0], found)) },
      catalog && !page && { icon: 'shuffle', label: 'Aleatorio', onPress: () => withSongs(find, shufflePlay) },
      providerId === 'youtube' && catalog && !page && { icon: 'radio-outline', label: 'Ir a su radio', onPress: () => playRadio({ artistId: artist.id, name: artist.name }) },
      (page ? Boolean(songs?.length) : catalog) && { icon: 'list', label: 'Añadir a la cola', onPress: () => withSongs(find, enqueueAll) },
      ...more,
      artist.providerId !== 'local' && !page && { icon: followed ? 'checkmark-circle' : 'person-add-outline', label: followed ? 'Dejar de seguir' : 'Seguir', active: followed,
        disabled: !editable, onPress: () => { actions.toggleArtist(artist); success(); onFeedback(followed ? `Ya no sigues a ${artist.name}.` : `Sigues a ${artist.name}.`); } },
      followed && pinItem(artist),
      link && { icon: 'share-outline', label: 'Compartir', onPress: () => shareText(`${artist.name}\n${link}`, artist.name) },
    ]);
  }, [actions, editable, enqueueAll, followedArtists, onFeedback, pinItem, play, playRadio, queryClient, shareText, shufflePlay, withSongs]);

  const showEntryMenu = useCallback((entry, context) => {
    if (isArtistEntry(entry) || (entry.name && !entry.title)) showArtistMenu(entry, context);
    else if (isOwnPlaylist(entry) || carriesSongs(entry) || entry.kind === 'album' || entry.kind === 'playlist' || entry.kind === 'mb-album') showCollectionMenu(entry, context);
    else showSongMenu(entry, context);
  }, [showArtistMenu, showCollectionMenu, showSongMenu]);

  /** Plays anything that has songs, or does something else with them (`then`): what a computer does without opening its menu. */
  const playEntry = useCallback((entry, then = found => play(found[0], found)) => {
    const artist = isArtistEntry(entry) || (entry.name && !entry.title);
    withSongs(artist ? () => artistSongs(entry, queryClient) : async () => collectionSongs(entry, { queryClient, tracksById }), then);
  }, [play, queryClient, tracksById, withSongs]);

  return useMemo(() => ({ showSongMenu, showEntryMenu, folderSheet, saveMix, playEntry }), [showSongMenu, showEntryMenu, folderSheet, saveMix, playEntry]);
}
