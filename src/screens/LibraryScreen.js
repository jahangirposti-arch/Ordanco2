import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Artwork, CreatorAvatar, artworkTone } from '../components/Artwork.js';
import { ActionButton, ButtonCapsule, Chip, EmptyState, Filters, IconButton, PlayButton, RoundAction } from '../components/Controls.js';
import { CoverTile } from '../components/CoverShelf.js';
import { showMenu } from '../components/GlassMenu.js';
import { showCreateMenu } from '../library/createMenu.js';
import { CollectionRow, CreatorRow, PendingReference } from '../components/MusicRows.js';
import { SlidingList } from '../components/SlidingList.js';
import { PlaylistCover, playlistTone } from '../library/PlaylistCover.js';
import { lastAddedFirst, playCounts, sortLibrary } from '../library/librarySort.js';
import { playlistView, sortTitle } from '../library/playlistView.js';
import { SongColumns, deskStore, useDesk } from '../desk/index.js';
import { isTable } from '../theme/layout.js';
import { FolderCover } from './FolderScreen.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { longPress } from '../components/longPress.js';
import { selection } from '../components/haptics.js';
import { firstCredit } from '../services/youtubeCredit.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useChromeScroll } from '../app/chrome.js';
import { useOnline } from '../app/useOnline.js';
import { playsOffline } from '../library/offline.js';
import { keyRadius, spacing, touch } from '../theme/tokens.js';

const sections = [
  { id: 'Playlists', label: 'Playlists' },
  { id: 'Canciones', label: 'Canciones' },
  { id: 'Álbumes', label: 'Álbumes' },
  { id: 'Artistas', label: 'Artistas' },
  { id: 'Archivos', label: 'Archivos' },
];
// In the window of a computer first comes what is not along its side already.
const deskSections = ['Canciones', 'Archivos', 'Playlists', 'Álbumes', 'Artistas'].map(id => sections.find(item => item.id === id));
const gridSections = new Set(['Playlists', 'Álbumes', 'Artistas']);
const songSections = new Set(['Canciones', 'Archivos']);
/** The orders of a section: how the menu names them, and how the line over the list tells the one in use. */
const orders = {
  recent: { label: 'Recientes primero', said: 'recientes primero', icon: 'time-outline' },
  alpha: { label: 'De la A a la Z', said: 'de la A a la Z', icon: 'text-outline' },
  plays: { label: 'Más escuchadas primero', said: 'más escuchadas primero', icon: 'stats-chart-outline' },
};
const nouns = {
  Playlists: ['playlist', 'playlists'], Álbumes: ['álbum', 'álbumes'],
  Artistas: ['artista', 'artistas'], Canciones: ['canción', 'canciones'], Archivos: ['archivo', 'archivos'],
};

/** Pinned items first, newest pin first; the rest keep their order. */
function pinFirst(rows, pinned) {
  if (!pinned.length) return rows;
  const rank = row => { const index = pinned.indexOf(row.id); return index < 0 ? Infinity : index; };
  return [...rows].sort((a, b) => rank(a) - rank(b));
}

// Songs from which a section can be searched, as in a playlist.
const searchFrom = 6;

/** The search field of Canciones and Archivos. With `onLeave` it was asked for: it is ready to be written in, and goes when it is left empty. */
function SongSearch({ query, onQuery, label, onLeave }) {
  const { color, styles, scheme } = useFolioTheme();
  const input = useRef(null);
  // Android closes its keyboard without leaving the field.
  useEffect(() => {
    const closed = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => closed.remove();
  }, []);
  return (
    <View style={[styles.search, ui.search]}>
      <Feather accessible={false} name="search" size={18} color={color.soft} />
      <TextInput ref={input} autoFocus={Boolean(onLeave)} onBlur={query ? undefined : onLeave} accessibilityLabel={label} value={query} onChangeText={onQuery} placeholder={label} autoCorrect={false}
        placeholderTextColor={color.faint} selectionColor={color.accent} keyboardAppearance={scheme === 'light' ? 'light' : 'dark'} returnKeyType="search"
        style={[styles.input, ui.input]} />
      {query ? <IconButton icon="x" iconSize={18} size={36} label="Borrar la búsqueda" tint={color.soft} onPress={() => { onQuery(''); if (onLeave) input.current?.focus(); }} /> : null}
    </View>
  );
}

/** A saved YouTube Music playlist (VL…), which belongs with the playlists rather than the albums. */
function isSavedPlaylist(item) {
  return item.kind === 'playlist' || item.id?.startsWith('VL');
}

const rowKey = row => row.type + row.id;

export const LibraryScreen = React.memo(function LibraryScreen({
  library, layout, collection: chosen, onSection, savedTracks, pendingSaved, deviceTracks, actions, nav, frame, bottomInset,
}) {
  const { styles, color } = useFolioTheme();
  const scrollProps = useChromeScroll();
  const { editable, canImport, tracksById, importing, addMusic, toggleSaved, toggleAlbum, toggleArtist } = actions;
  const pinned = useMemo(() => library.preferences.pinned ?? [], [library.preferences.pinned]);
  // Every song of the library once, the last added first: the favourites, then the songs of every playlist.
  const allSongs = useMemo(() => uniqueRecordings([...lastAddedFirst(savedTracks),
    ...lastAddedFirst(library.lists).flatMap(list => lastAddedFirst(list.ids).map(id => tracksById.get(id))).filter(entry => entry?.title)]),
  [savedTracks, library.lists, tracksById]);
  // The songs can be narrowed to one artist, as on Spotify.
  const [favoriteArtist, setFavoriteArtist] = useState(null);
  const favoriteArtists = useMemo(() => {
    const counts = new Map();
    for (const track of allSongs) {
      const name = track.primaryArtist || firstCredit(track.artist);
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name]) => name);
  }, [allSongs]);
  const artistFilter = favoriteArtists.includes(favoriteArtist) ? favoriteArtist : null;
  // Without a connection the songs can be narrowed to those of the device; it stops counting once back online.
  const online = useOnline();
  const [deviceOnly, setDeviceOnly] = useState(false);
  const onlyOffline = !online && deviceOnly;
  // Each song section keeps its own search.
  const [queries, setQueries] = useState({});
  const visibleSections = (layout.onTable ? deskSections : sections).filter(item => library.preferences.librarySections?.includes(item.id) ?? true);
  // A section hidden in Ajustes falls back to the first one still shown.
  const collection = visibleSections.some(item => item.id === chosen) ? chosen : visibleSections[0]?.id ?? 'Playlists';
  const showPending = !library.preferences.hideUnplayable;
  const query = songSections.has(collection) ? queries[collection] ?? '' : '';
  const searchable = collection === 'Canciones' ? allSongs.length >= searchFrom : collection === 'Archivos' && deviceTracks.length >= searchFrom;
  const onQuery = text => setQueries(previous => ({ ...previous, [collection]: text }));
  // On a computer the field to look for things is the one over the page: this one only comes when it is asked for.
  const [filtering, setFiltering] = useState(false);
  const field = searchable && (!layout.onTable || filtering || Boolean(query));
  const folders = library.folders;
  // Only songs have play counts: the other sections then keep the recent order.
  const sorts = songSections.has(collection) ? ['recent', 'alpha', 'plays'] : ['recent', 'alpha'];
  const sort = sorts.includes(library.preferences.librarySort) ? library.preferences.librarySort : 'recent';
  const playsOf = useMemo(() => sort === 'plays' ? playCounts(library.history) : undefined, [library.history, sort]);
  // On a computer the songs are put in order by the columns of their table too, which only that window keeps.
  const table = isTable(layout) && songSections.has(collection);
  const { songSort } = useDesk();
  const column = table && songSort ? songSort : 'added';
  const said = column === 'added' ? orders[sort].said : 'por ' + sortTitle(column).toLowerCase();
  const grid = gridSections.has(collection) && library.preferences.libraryView !== 'list';
  // A face and a name take less than a cover with its two lines.
  const faces = collection === 'Artistas';
  const columns = !grid ? 1 : layout.desk && !layout.largeText ? layout.shelfCount + (faces ? 1 : 0) : layout.largeText ? (layout.contentWidth >= 520 ? 2 : 1)
    : layout.contentWidth >= 800 ? 5 : layout.contentWidth >= 600 ? 4 : layout.contentWidth >= (faces ? 320 : 420) ? 3 : 2;
  const tileSize = Math.max(0, Math.floor((layout.contentWidth - spacing.md * (columns - 1)) / columns));

  const data = useMemo(() => {
    switch (collection) {
      // Your playlists first, then the YouTube Music playlists you saved, as in Spotify.
      // Folders first; a playlist inside one is shown in its folder only.
      case 'Playlists': {
        const filed = new Set(folders.flatMap(folder => folder.ids));
        return [...sortLibrary(lastAddedFirst(folders), sort).map(item => ({ type: 'folder', id: item.id, item })),
          ...pinFirst([...sortLibrary(lastAddedFirst(library.lists.filter(item => !filed.has(item.id))), sort).map(item => ({ type: 'playlist', id: item.id, item })),
            ...sortLibrary(library.savedAlbums.filter(item => isSavedPlaylist(item) && item.title), sort).map(item => ({ type: 'album', id: item.id, item }))], pinned)];
      }
      case 'Canciones': return [...playlistView(sortLibrary(allSongs.filter(item => (!artistFilter || (item.primaryArtist || firstCredit(item.artist)) === artistFilter)
        && (!onlyOffline || playsOffline(item))),
        sort, playsOf), { query, sort: column }).map(item => ({ type: 'track', id: item.id, item })),
        ...(showPending && !artistFilter && !onlyOffline && !query.trim() ? pendingSaved.map(id => ({ type: 'pending', id, kind: 'Canción', onRemove: () => toggleSaved({ id }) })) : [])];
      case 'Álbumes': return pinFirst(sortLibrary(library.savedAlbums.filter(item => !isSavedPlaylist(item)), sort).filter(item => item.title || showPending).map(item => item.title
        ? { type: 'album', id: item.id, item } : { type: 'pending', id: item.id, kind: 'Álbum', onRemove: () => toggleAlbum(item) }), pinned);
      case 'Artistas': return pinFirst(sortLibrary(library.followedArtists, sort).filter(item => item.name || showPending).map(item => item.name
        ? { type: 'artist', id: item.id, item } : { type: 'pending', id: item.id, kind: 'Artista', onRemove: () => toggleArtist(item) }), pinned);
      default: return playlistView(sortLibrary(lastAddedFirst(deviceTracks), sort, playsOf), { query, sort: column }).map(item => ({ type: 'track', id: item.id, item }));
    }
  }, [collection, library.lists, library.savedAlbums, library.followedArtists, pendingSaved, allSongs, deviceTracks,
    sort, playsOf, toggleSaved, toggleAlbum, toggleArtist, showPending, pinned, artistFilter, folders, query, column, onlyOffline]);
  const playable = useMemo(() => data.filter(entry => entry.type === 'track').map(entry => entry.item), [data]);
  // Playing starts with a song that can sound now.
  const first = (online ? null : playable.find(playsOffline)) ?? playable[0];
  const [singular, plural] = nouns[collection] ?? ['elemento', 'elementos'];

  function renderItem({ item: row, index }) {
    const { item } = row;
    // Offset each grid cell so the gaps between covers stay equal whatever the column count.
    const cell = [ui.cell, { paddingStart: (index % columns) * spacing.md / columns }];
    if (row.type === 'pending') return <PendingReference id={row.id} kind={row.kind} onRemove={row.onRemove} />;
    if (row.type === 'track') return nav.renderTracks([item], playable, false);
    if (row.type === 'folder') {
      const count = item.ids.length;
      const detail = count + (count === 1 ? ' playlist' : ' playlists');
      if (grid) return <View style={cell}><CoverTile title={item.title} detail={`Carpeta · ${detail}`} size={tileSize} label={`Abrir la carpeta ${item.title}, ${detail}`}
        onPress={() => nav.openFolder(item.id)} onLongPress={() => nav.showDialog('folder', nav.folderSheet(item))} cover={<FolderCover folder={item} lists={library.lists} tracksById={tracksById} size={tileSize} />} /></View>;
      return (
        <Pressable accessibilityRole="button" accessibilityLabel={`Abrir la carpeta ${item.title}, ${detail}`} onPress={() => nav.openFolder(item.id)}
          {...longPress(() => nav.showDialog('folder', nav.folderSheet(item)))}
          style={({ pressed }) => [styles.trackRow, styles.creatorRow, pressed && styles.pressed]}>
          <FolderCover folder={item} lists={library.lists} tracksById={tracksById} size={52} />
          <View style={styles.grow}>
            <Text style={styles.trackTitle} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.muted} numberOfLines={1}>{['Carpeta', detail].join(' · ')}</Text>
          </View>
          <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
        </Pressable>
      );
    }
    if (row.type === 'playlist') {
      const count = item.ids.length;
      const detail = (pinned.includes(item.id) ? 'Fijada · ' : '') + count + (count === 1 ? ' canción' : ' canciones');
      if (grid) return <View style={cell}><CoverTile opens tone={() => playlistTone(item, tracksById)} title={item.title} detail={detail} size={tileSize} label={`Abrir ${item.title}, ${detail}`}
        onPress={() => nav.openPlaylist(item.id)} onLongPress={() => nav.showEntryMenu(item)} cover={<PlaylistCover list={item} tracksById={tracksById} size={tileSize} />} /></View>;
      return (
        <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${item.title}, ${detail}`} onPress={() => nav.openPlaylist(item.id)}
          {...longPress(() => nav.showEntryMenu(item))}
          style={({ pressed }) => [styles.trackRow, styles.creatorRow, pressed && styles.pressed]}>
          <PlaylistCover list={item} tracksById={tracksById} size={52} />
          <View style={styles.grow}>
            <Text style={styles.trackTitle} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.muted} numberOfLines={1}>{['Playlist', detail].join(' · ')}</Text>
          </View>
          <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
        </Pressable>
      );
    }
    if (row.type === 'album') {
      const openAlbum = () => item.kind === 'mb-album' ? nav.openMusicBrainz(item) : nav.openCollection(item);
      const pinMark = pinned.includes(item.id) ? 'Fijado' : null;
      if (grid) return <View style={cell}><CoverTile opens tone={() => artworkTone(item)} title={item.title} detail={[pinMark, item.artist ?? (isSavedPlaylist(item) ? 'Playlist' : 'Álbum')].filter(Boolean).join(' · ')}
        size={tileSize} label={'Abrir ' + item.title} onPress={openAlbum} onLongPress={() => nav.showEntryMenu(item)} cover={<Artwork track={item} size={tileSize} />} /></View>;
      return <CollectionRow collection={item} onPress={openAlbum} onLongPress={() => nav.showEntryMenu(item)} caption={pinMark} />;
    }
    const openArtist = () => item.kind === 'mb-artist' ? nav.openMusicBrainz(item) : nav.openCreator(item);
    const artistPin = pinned.includes(item.id);
    if (grid) return <View style={cell}><CoverTile centered title={item.name} detail={artistPin ? 'Fijado' : undefined} size={tileSize} label={'Ver artista: ' + item.name + (artistPin ? ', fijado' : '')}
      onPress={openArtist} onLongPress={() => nav.showEntryMenu(item)} cover={<CreatorAvatar creator={item} size={tileSize} />} /></View>;
    return <CreatorRow creator={item} onPress={openArtist} onLongPress={() => nav.showEntryMenu(item)} caption={artistPin ? 'Fijado · Artista' : undefined} />;
  }

  const emptyCopy = {
    Playlists: ['Aún no tienes playlists', 'Crea una o guarda las que te gusten.', 'list'],
    Álbumes: ['Sin álbumes guardados', 'Guarda un álbum con su botón ⊕.', 'disc'],
    Artistas: ['No sigues a ningún artista', 'Pulsa Seguir en el perfil de un artista.', 'mic'],
    Canciones: ['Aún no tienes canciones', 'Aquí estarán tus favoritas y las de tus playlists.', 'music'],
    Archivos: ['Sin archivos', 'FLAC, WAV, MP3, AAC o M4A de tu dispositivo.', 'folder'],
  }[collection];
  const emptyText = onlyOffline && collection === 'Canciones' && !query.trim() ? ['Nada para escuchar sin conexión', 'Añade archivos de audio en Archivos y podrás oírlos siempre.', 'wifi-off']
    : query.trim() ? ['Sin resultados', `Nada coincide con «${query.trim()}».`, 'search'] : emptyCopy;

  const chooseOrder = () => showMenu('Orden de la biblioteca', sorts.map(id => ({ icon: orders[id].icon, label: orders[id].label, active: id === sort && column === 'added', onPress: () => {
    if (column !== 'added') deskStore.set({ songSort: '' });
    if (id === sort) return;
    selection();
    nav.setPreference({ librarySort: id });
  } })));
  const create = () => showCreateMenu({ nav, filesDisabled: !canImport || importing, onFiles: () => {
    onSection('Archivos');
    addMusic();
  } });

  const header = (
    <View style={ui.header}>
      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" style={[styles.heading, styles.grow]}>Biblioteca</Text>
        {/* On a computer all of it is in the «+» of the library, along the side of the window. */}
        {layout.onTable ? null : <ButtonCapsule>
          <IconButton icon="download" iconSize={20} label="Importar playlist" disabled={!editable} onPress={() => nav.showDialog('import')} />
          <IconButton icon="plus" iconSize={23} label="Crear o añadir" disabled={!editable} onPress={create} />
        </ButtonCapsule>}
      </View>
      {visibleSections.length > 1 ? <Filters items={visibleSections} value={collection} onChange={onSection} /> : null}
      {online ? null : <View style={ui.offline}>
        <Text accessibilityLiveRegion="polite" style={[styles.muted, styles.grow]}>Sin conexión. Suenan tus archivos y las canciones incluidas.</Text>
        {collection === 'Canciones' ? <Chip icon="wifi-off" label="Solo disponibles" selected={deviceOnly} onPress={() => setDeviceOnly(value => !value)} /> : null}
      </View>}
      {field ? <SongSearch key={collection} query={query} onQuery={onQuery} label={`${layout.onTable ? 'Filtrar' : 'Buscar en'} ${collection === 'Archivos' ? 'tus archivos' : 'tus canciones'}`}
        onLeave={layout.onTable ? () => setFiltering(false) : undefined} /> : null}
      {collection === 'Canciones' && favoriteArtists.length > 1 ? (
        <Filters value={artistFilter ?? ''} onChange={name => setFavoriteArtist(name || null)}
          items={[{ id: '', label: 'Todas' }, ...favoriteArtists.map(name => ({ id: name, label: name }))]} />
      ) : null}
      {data.length ? <View style={[styles.sectionRow, ui.toolbar]}>
        <Text style={[styles.muted, styles.grow, ui.count]}>{data.length === 1 ? `1 ${singular}` : `${data.length} ${plural}, ${said}`}</Text>
        {searchable && !field ? <IconButton icon="search" iconSize={19} label={collection === 'Archivos' ? 'Filtrar tus archivos' : 'Filtrar tus canciones'} onPress={() => setFiltering(true)} /> : null}
        {data.length > 1 ? (
          <IconButton label={`Orden: ${said}`} hint="Elige otro orden" onPress={chooseOrder}>
            <Ionicons accessible={false} name="filter" size={21} color={color.ink} />
          </IconButton>
        ) : null}
        {gridSections.has(collection) ? (
          <IconButton icon={grid ? 'list' : 'grid'} iconSize={20} label={grid ? 'Ver como lista' : 'Ver como cuadrícula'}
            onPress={() => nav.setPreference({ libraryView: grid ? 'list' : 'grid' })} />
        ) : null}
        {/* The songs are played from the same row, so that the first of them is as near as it can be. */}
        {songSections.has(collection) && playable.length ? <>
          <RoundAction icon="shuffle" label={`Reproducir ${collection.toLowerCase()} en orden aleatorio`} onPress={() => nav.shufflePlay(playable)} />
          <PlayButton size={44} groove={false} label={`Reproducir ${collection.toLowerCase()}`} onPress={() => nav.play(first, playable)} />
        </> : null}
      </View> : null}
      {collection === 'Archivos' ? (
        <View style={ui.playRow}>
          <ActionButton icon="plus" disabled={!canImport || importing} onPress={addMusic}>
            {importing ? 'Importando…' : 'Añadir archivos de audio'}
          </ActionButton>
        </View>
      ) : null}
      {table && playable.length > 1 ? <SongColumns sort={column} natural="" onSort={next => deskStore.set({ songSort: next })} /> : null}
    </View>
  );

  return (
    <View style={[styles.grow, ui.column, { maxWidth: frame.maxWidth }]}>
      <SlidingList {...scrollProps} key={`columns-${columns}`} data={data} view={[collection, artistFilter, onlyOffline, query].join()} numColumns={columns}
        keyExtractor={rowKey} renderItem={renderItem}
        contentContainerStyle={{ paddingHorizontal: frame.paddingHorizontal, paddingTop: frame.paddingTop, paddingBottom: 32 + bottomInset }}
        scrollIndicatorInsets={{ bottom: bottomInset }} ListHeaderComponent={header} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        ListEmptyComponent={emptyText ? (
          <EmptyState icon={emptyText[2]} title={emptyText[0]} text={emptyText[1]}>
            {query.trim() || (onlyOffline && collection === 'Canciones') ? null : collection === 'Playlists' ? <ActionButton icon="plus" strong disabled={!editable} onPress={() => nav.showDialog('create')}>Crear playlist</ActionButton>
              // Archivos already has its button above the list.
              : collection === 'Archivos' ? null
                : <ActionButton icon="search" strong onPress={nav.browseOnline}>Explorar el catálogo</ActionButton>}
          </EmptyState>
        ) : null} />
    </View>
  );
});


const ui = StyleSheet.create({
  column: { width: '100%', alignSelf: 'center' },
  header: { gap: spacing.sm, marginBottom: spacing.md },
  toolbar: { minHeight: touch.min, marginTop: spacing.xs },
  count: { marginTop: 0 },
  playRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs, marginBottom: spacing.sm },
  cell: { paddingBottom: spacing.lg },
  offline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  search: { minHeight: 44, borderRadius: keyRadius(44) },
  input: { minHeight: 42, fontSize: 16, paddingVertical: 0 },
});
