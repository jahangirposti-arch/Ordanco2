import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { albumOf, collectionSongs, hasAlbumPage } from '../catalog/collectionSongs.js';
import { catalogQuery } from '../catalog/useCatalogResults.js';
import { showAlert } from '../components/AppAlert.js';
import { Artwork, ArtworkCollage, CreatorAvatar } from '../components/Artwork.js';
import { showMenu } from '../components/GlassMenu.js';
import { selection, success } from '../components/haptics.js';
import { isArtistEntry } from '../components/MusicShelves.js';
import { FolderCover, insideFolder } from '../library/FolderCover.js';
import { artistCatalog } from '../library/listeningStats.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { repeatedPositions } from '../library/playlistDuplicates.js';
import { folderOf } from '../library/playlistFolders.js';
import { songCount } from '../library/playlistSeed.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { parsePlaylistLink } from '../services/playlistImport.js';
import { soundOf } from '../services/songVersions.js';
import { useHandlers } from './useHandlers.js';

const preparing = 'Preparando las canciones…';
// Songs that arrive sooner than this are not worth a notice.
const patience = 450;

/** A playlist of the listener's, which is a list of ids. */
const isOwnPlaylist = entry => Array.isArray(entry?.ids);
/** A mix of the app's, or an album made of files of the device: it carries its songs. */
const carriesSongs = entry => Boolean(entry?.tracks?.length);
const isArtist = entry => isArtistEntry(entry) || Boolean(entry.name && !entry.title);

/** The songs of an artist that are listened to the most. */
async function artistSongs(artist, queryClient) {
  if (artist.tracks?.length) return artist.tracks;
  const { pages } = await queryClient.fetchInfiniteQuery(catalogQuery({ providerId: artistCatalog(artist), mode: 'creator', entityId: artist.id }));
  return pages.flatMap(found => found.tracks ?? []);
}

/** What an album, a playlist of the catalogue or a mix has at the head of its menu. */
function collectionHead(entry) {
  const collage = carriesSongs(entry) && entry.kind !== 'album';
  return { title: entry.title, detail: entry.artist ?? (carriesSongs(entry) ? songCount(entry.tracks.length) : entry.kind === 'playlist' ? 'Playlist' : 'Álbum'),
    cover: size => (collage ? <ArtworkCollage tracks={entry.tracks} size={size} /> : <Artwork track={entry} size={size} />) };
}

/**
 * The menus of everything that has a cover: songs, playlists, folders, albums, mixes and artists. There is one of each, and it is
 * the same wherever it is asked for: in Home, Search and the library, on the page of the thing and in the player. What a menu does is
 * said by the page's notice, with a way back where there is one.
 *
 * `showEntryMenu(entry, context)` takes any of them. `songs` are the ones its page is showing, and what else the context has is what
 * only that place can do: `canPick` and `list` in the rows of a page (choose several, take it out of that playlist), `onPick`, `onReorder`
 * and `onDeleted` on the page of a playlist, and in the player `views`, the other ways of having what sounds on show.
 *
 * `about` is what the app knows of a song and `does` what it can do with one: their functions are asked for when a menu opens.
 */
export function useEntryMenus({ library, actions, savedIndex, about, does }) {
  const queryClient = useQueryClient();
  const { editable, tracksById } = actions;
  const { savedAlbums, followedArtists, lists, folders } = library;
  const { pinned } = library.preferences;
  const { onFeedback, showDialog } = does;

  /** The songs of an entry, given to `then`: asked for if its page has not been open. */
  const withSongs = (find, then) => {
    const waiting = setTimeout(() => onFeedback(preparing), patience);
    find().then(songs => {
      onFeedback(current => (current === preparing ? '' : current));
      if (songs.length) then(songs);
      else onFeedback('Aún no tiene canciones que puedan sonar.');
    }).catch(() => onFeedback('No se pudieron cargar sus canciones. Comprueba tu conexión.')).finally(() => clearTimeout(waiting));
  };
  const songsOf = (entry, songs) => async () => (songs?.length ? songs : collectionSongs(entry, { queryClient, tracksById }));

  /** What is done the most with anything that has songs. */
  const listening = (find, disabled = false) => [
    { icon: 'play', label: 'Reproducir', disabled, onPress: () => withSongs(find, found => does.play(found[0], found)) },
    { icon: 'shuffle', label: 'Aleatorio', disabled, onPress: () => withSongs(find, does.shufflePlay) },
    { icon: 'list', label: 'Añadir a la cola', short: 'A la cola', disabled, onPress: () => withSongs(find, does.enqueueAll) },
  ];

  const pinItem = entry => {
    const isPinned = pinned.includes(entry.id);
    const name = entry.title ?? entry.name;
    return { icon: isPinned ? 'pin' : 'pin-outline', label: isPinned ? 'Dejar de fijar' : 'Fijar arriba', active: isPinned, disabled: !editable,
      hint: 'En tu biblioteca y en Inicio', onPress: () => {
        selection();
        does.setPreference({ pinned: isPinned ? pinned.filter(id => id !== entry.id) : [entry.id, ...pinned] });
        onFeedback(isPinned ? `«${name}» ya no está arriba en tu biblioteca.` : `«${name}» está arriba en tu biblioteca.`);
      } };
  };

  const showSongMenu = (track, { canPick = false, list = undefined, views = [] } = {}) => {
    const saved = Boolean(savedIndex.find(track));
    const imported = about.isImported(track);
    const hidden = about.isHidden(track);
    // Which recording of it is heard, for one whose video has another sound than its record.
    const sound = soundOf(track);
    showMenu(`Opciones de ${track.title}`, [
      [
        { icon: saved ? 'heart' : 'heart-outline', label: saved ? 'Quitar de favoritos' : 'Añadir a favoritos', active: saved, disabled: !editable, onPress: () => does.saveSong(track) },
        list && { icon: 'remove-circle-outline', label: 'Quitar de la playlist', disabled: !editable, onPress: () => {
          actions.removeTracks(list.id, [track]);
          onFeedback({ text: `Fuera de «${list.title}».`, action: 'Deshacer', onAction: () => {
            actions.restoreTracks(list.id, list.ids, [track]);
            onFeedback('');
          } });
        } },
      ],
      [
        track.kind !== 'station' && !imported && { icon: 'radio-outline', label: 'Ir a su radio', hint: 'Canciones que van con esta, sin parar', onPress: () => does.playRadio(track) },
        hasAlbumPage(track) && { icon: 'disc-outline', label: 'Ir al álbum', onPress: () => does.openCollection(albumOf(track)) },
        track.creatorId && { icon: 'person-outline', label: 'Ir al artista', onPress: () => does.openCreator({ id: track.creatorId, name: track.artist,
          handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId }) },
        sound && { icon: sound === 'video' ? 'musical-notes-outline' : 'film-outline', label: sound === 'video' ? 'Oír la canción del disco' : 'Oír el audio del vídeo',
          hint: sound === 'video' ? 'Ahora suena el audio de su vídeo' : 'Ahora suena la canción del disco', onPress: () => does.hearVideo(track, sound !== 'video') },
      ],
      [
        { icon: 'information-circle-outline', label: track.kind === 'station' ? 'Información' : 'Información y créditos', onPress: () => showDialog('info', { track }) },
        ...views,
        canPick && { icon: 'checkmark-done-outline', label: 'Seleccionar varias', onPress: () => does.startPicking(track) },
      ],
      [
        about.inHistory(track) && { icon: 'time-outline', label: 'Quitar del historial', onPress: () => does.removeFromHistory(track) },
        about.canHide(track) && { icon: hidden ? 'thumbs-down' : 'thumbs-down-outline', label: hidden ? 'Volver a recomendar' : 'No recomendar', active: hidden, disabled: !editable,
          hint: hidden ? undefined : 'No aparecerá en tus mezclas ni en Para ti', onPress: () => does.toggleHidden(track) },
        imported && { icon: 'trash-outline', label: 'Eliminar del dispositivo', hint: 'Borra el archivo importado', destructive: true, disabled: !editable, onPress: () => does.deleteImported(track) },
      ],
    ], {
      head: { title: track.title, detail: track.artist, cover: size => <Artwork track={track} size={size} /> },
      quick: [
        { icon: 'return-down-forward', label: 'Reproducir a continuación', short: 'A continuación', hint: 'Suena después de esta canción', onPress: () => does.queueSong(track, true) },
        { icon: 'list', label: 'Añadir a la cola', short: 'A la cola', onPress: () => does.queueSong(track, false) },
        { icon: 'add-circle-outline', label: 'Añadir a una playlist', short: 'A una playlist', disabled: !editable, onPress: () => showDialog('add', { track }) },
      ],
    });
  };

  /** The covers a playlist can have. */
  const coverChoices = list => [
    { icon: 'color-palette-outline', label: 'Diseñar portada', hint: 'Colores, texto, icono o tus carátulas', onPress: () => showDialog('cover', { playlistId: list.id, onCoverDesigned: () => onFeedback('Portada guardada.') }) },
    { icon: 'image-outline', label: list.cover ? 'Elegir otra imagen' : 'Elegir una imagen', hint: 'Una imagen de tu dispositivo',
      onPress: () => actions.chooseCover(list.id).catch(() => onFeedback('No se pudo usar esa imagen.')) },
    list.cover && { icon: 'grid-outline', label: 'Usar sus carátulas', hint: 'Con las carátulas de las canciones', onPress: () => actions.removeCover(list.id) },
  ];

  /** The folders a playlist can go into, and the way out of the one it is in. */
  const folderChoices = list => {
    const now = folderOf(folders, list.id);
    const moved = folder => onFeedback(folder ? `«${list.title}» está ahora en «${folder.title}».` : `«${list.title}» ya no está en ninguna carpeta.`);
    const move = folder => { actions.moveToFolder(list.id, folder?.id ?? null); moved(folder); };
    return [
      { icon: 'add', label: 'Nueva carpeta', onPress: () => showDialog('folder-create', { playlistId: list.id, onMoved: moved }) },
      folders.map(folder => ({ icon: 'folder-outline', label: folder.title, chosen: folder.id === now?.id, onPress: () => { if (folder.id !== now?.id) move(folder); } })),
      now && { icon: 'exit-outline', label: 'Sacar de la carpeta', hint: 'Vuelve a la lista de playlists', onPress: () => move(null) },
    ];
  };

  const showPlaylistMenu = (list, { songs, onPick, onReorder, onDeleted }) => {
    const empty = !list.ids.length;
    // The same song twice is shown once: the copies can be taken out.
    const repeats = repeatedPositions(list.ids, id => tracksById.get(id) ?? { id }).length;
    showMenu(`Opciones de ${list.title}`, [
      [
        pinItem(list),
        parsePlaylistLink(list.source) && { icon: 'refresh', label: 'Actualizar', hint: 'Añade las canciones nuevas de la playlist original', disabled: !editable,
          onPress: () => does.importPlaylist(list.source) },
      ],
      [
        { icon: 'create-outline', label: 'Editar nombre y letra', hint: 'También su descripción', disabled: !editable, onPress: () => showDialog('details', { playlistId: list.id }) },
        { icon: 'image-outline', label: 'Portada', disabled: !editable, items: () => coverChoices(list) },
        { icon: 'folder-outline', label: 'Mover a una carpeta', value: folderOf(folders, list.id)?.title, disabled: !editable, items: () => folderChoices(list) },
      ],
      [
        { icon: 'add', label: 'Añadir canciones', disabled: !editable, onPress: () => showDialog('edit', { playlistId: list.id }) },
        onPick && { icon: 'checkmark-done-outline', label: 'Seleccionar canciones', disabled: empty, onPress: onPick },
        onReorder && { icon: 'swap-vertical', label: 'Ordenar a mano', disabled: !editable || list.ids.length < 2, onPress: onReorder },
        repeats > 0 && { icon: 'cut-outline', label: 'Quitar repetidas', value: String(repeats), disabled: !editable, onPress: () => {
          const before = list.ids;
          actions.removeRepeats(list.id);
          onFeedback({ text: repeats === 1 ? 'Quitada 1 canción repetida.' : `Quitadas ${repeats} canciones repetidas.`, action: 'Deshacer',
            onAction: () => { actions.setPlaylistSongs(list.id, before); onFeedback(''); } });
        } },
      ],
      [
        { icon: 'copy-outline', label: 'Duplicar', disabled: !editable, onPress: () => { if (actions.duplicatePlaylist(list.id)) onFeedback('Playlist duplicada.'); } },
        { icon: 'trash-outline', label: 'Eliminar playlist', destructive: true, disabled: !editable, onPress: () => showAlert('¿Eliminar la playlist?', `«${list.title}» se eliminará de este dispositivo.`, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Eliminar', style: 'destructive', onPress: () => { actions.deletePlaylist(list.id); onDeleted?.(); } },
        ]) },
      ],
    ], { head: { title: list.title, detail: songCount(list.ids.length), cover: size => <PlaylistCover list={list} tracksById={tracksById} size={size} /> }, quick: listening(songsOf(list, songs), empty) });
  };

  /** A folder of playlists. Its playlists stay in the library when it goes, so `onDeleted` is only for its own page. */
  const showFolderMenu = (folder, { onDeleted = undefined } = {}) => {
    const inside = insideFolder(folder, lists);
    const songs = async () => uniqueRecordings((await Promise.all(inside.map(list => collectionSongs(list, { queryClient, tracksById })))).flat());
    showMenu(`Opciones de ${folder.title}`, [
      [
        { icon: 'add', label: 'Añadir playlists', hint: 'Elige las que van en esta carpeta', disabled: !editable, onPress: () => showDialog('folder-add', { folderId: folder.id }) },
        { icon: 'create-outline', label: 'Cambiar nombre', disabled: !editable, onPress: () => showDialog('folder-rename', { folderId: folder.id }) },
      ],
      [{ icon: 'trash-outline', label: 'Eliminar carpeta', hint: 'Sus playlists se quedan en tu biblioteca', destructive: true, disabled: !editable,
        onPress: () => showAlert('¿Eliminar la carpeta?', `Las playlists de «${folder.title}» se quedan en tu biblioteca.`, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Eliminar', style: 'destructive', onPress: () => { actions.deleteFolder(folder.id); onDeleted?.(); } },
        ]) }],
    ], { head: { title: folder.title, detail: ['Carpeta', inside.length === 1 ? '1 playlist' : `${inside.length} playlists`].join(' · '),
      cover: size => <FolderCover folder={folder} lists={lists} tracksById={tracksById} size={size} marked={false} /> },
    quick: listening(songs, !inside.some(list => list.ids.length)) });
  };

  /** A mix as a playlist of the listener's, which no longer changes. Gives its id. */
  const saveMix = entry => {
    const id = actions.createPlaylistFrom(entry.title, entry.tracks);
    if (!id) return null;
    success();
    onFeedback(`«${entry.title}» está ahora entre tus playlists.`);
    return id;
  };

  /** `more` are the options that only its own page has. */
  const showCollectionMenu = (entry, { songs, more }) => {
    const mix = carriesSongs(entry);
    const saved = savedAlbums.some(item => item.id === entry.id);
    const savable = !mix && (entry.kind === 'mb-album' || entry.providerId === 'youtube' || saved || (entry.kind === 'album' && (entry.providerId ?? 'audius') === 'audius'));
    showMenu(`Opciones de ${entry.title}`, [
      [
        savable && { icon: saved ? 'checkmark-circle' : 'add-circle-outline', label: saved ? 'Quitar de tu biblioteca' : 'Guardar en tu biblioteca', active: saved, disabled: !editable,
          onPress: () => { actions.toggleAlbum(entry); success(); onFeedback(saved ? 'Fuera de tu biblioteca.' : 'Guardado en tu biblioteca.'); } },
        mix && { icon: 'add-circle-outline', label: 'Guardar como playlist', disabled: !editable, onPress: () => saveMix(entry) },
        saved && pinItem(entry),
      ],
      entry.creatorId && { icon: 'person-outline', label: 'Ir al artista', onPress: () => does.openCreator({ id: entry.creatorId, name: entry.artist, providerId: entry.providerId ?? 'audius' }) },
      more,
    ], { head: collectionHead(entry), quick: listening(songsOf(entry, songs)) });
  };

  const showArtistMenu = (artist, { songs }) => {
    const followed = followedArtists.some(item => item.id === artist.id);
    const providerId = artistCatalog(artist);
    const catalog = artist.kind !== 'mb-artist';
    showMenu(`Opciones de ${artist.name}`, [
      [
        artist.providerId !== 'local' && providerId !== 'deezer' && { icon: followed ? 'checkmark-circle' : 'person-add-outline', label: followed ? 'Dejar de seguir' : 'Seguir', active: followed,
          disabled: !editable, onPress: () => { actions.toggleArtist(artist); success(); onFeedback(followed ? `Ya no sigues a ${artist.name}.` : `Sigues a ${artist.name}.`); } },
        followed && pinItem(artist),
      ],
      providerId === 'youtube' && catalog && { icon: 'radio-outline', label: 'Ir a su radio', hint: 'Lo suyo y lo de artistas parecidos, sin parar', onPress: () => does.playRadio({ artistId: artist.id, name: artist.name }) },
    ], { head: { title: artist.name, detail: 'Artista', cover: size => <CreatorAvatar creator={artist} size={size} /> },
      quick: catalog || songs?.length ? listening(async () => (songs?.length ? songs : artistSongs(artist, queryClient))) : [] });
  };

  const showEntryMenu = (entry, context = {}) => {
    if (isArtist(entry)) showArtistMenu(entry, context);
    else if (isOwnPlaylist(entry)) showPlaylistMenu(entry, context);
    else if (carriesSongs(entry) || ['album', 'playlist', 'mb-album'].includes(entry.kind)) showCollectionMenu(entry, context);
    else showSongMenu(entry, context);
  };

  /** Plays anything that has songs, or does something else with them (`then`): what a computer does without opening its menu. */
  const playEntry = (entry, then = found => does.play(found[0], found)) => {
    withSongs(isArtist(entry) ? () => artistSongs(entry, queryClient) : songsOf(entry), then);
  };

  return useHandlers({ showSongMenu, showEntryMenu, showFolderMenu, saveMix, playEntry });
}
