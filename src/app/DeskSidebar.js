import React, { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Artwork, CreatorAvatar } from '../components/Artwork.js';
import { IconButton } from '../components/Controls.js';
import { longPress } from '../components/longPress.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { lastAddedFirst } from '../library/librarySort.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { FolderCover } from '../screens/FolderScreen.js';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, spacing } from '../theme/tokens.js';
import { Brand, Navigation } from './Navigation.js';

const coverSize = 40;
// It answers the pointer whole (desktop/bridge/surface.js).
const rowHover = { dataSet: { row: '' } };
const songs = count => `${count} ${count === 1 ? 'canción' : 'canciones'}`;

/** What there is in the library, what is pinned first: the folders, the playlists, the albums and the artists. */
function rowsOf(library) {
  const { pinned = [] } = library.preferences;
  const filed = new Set(library.folders.flatMap(folder => folder.ids));
  const rows = [
    ...lastAddedFirst(library.folders).map(item => ({ type: 'folder', item, title: item.title, detail: `Carpeta · ${item.ids.length}` })),
    ...lastAddedFirst(library.lists.filter(item => !filed.has(item.id))).map(item => ({ type: 'playlist', item, title: item.title, detail: songs(item.ids.length) })),
    ...library.savedAlbums.filter(item => item.title).map(item => ({ type: 'album', item, title: item.title,
      detail: item.kind === 'playlist' || item.id.startsWith('VL') ? 'Playlist' : ['Álbum', item.artist].filter(Boolean).join(' · ') })),
    ...library.followedArtists.filter(item => item.name).map(item => ({ type: 'artist', item, title: item.name, detail: 'Artista' })),
  ];
  const place = row => { const at = pinned.indexOf(row.item.id); return at < 0 ? Infinity : at; };
  return rows.map((row, at) => ({ row, at, pin: place(row) })).sort((a, b) => (a.pin === b.pin ? a.at - b.at : a.pin - b.pin))
    .map(({ row, pin }) => ({ ...row, pinned: pin < Infinity }));
}

const LibraryRow = React.memo(function LibraryRow({ row, open, library, tracksById, nav }) {
  const { color, styles } = useFolioTheme();
  const { type, item, title, detail, pinned } = row;
  const go = () => {
    if (type === 'folder') nav.openFolder(item.id);
    else if (type === 'playlist') nav.openPlaylist(item.id);
    else if (type === 'album') (item.kind === 'mb-album' ? nav.openMusicBrainz : nav.openCollection)(item);
    else (item.kind === 'mb-artist' ? nav.openMusicBrainz : nav.openCreator)(item);
  };
  const options = () => (type === 'folder' ? nav.showDialog('folder', nav.folderSheet(item)) : nav.showEntryMenu(item));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${title}, ${detail}`} accessibilityState={{ selected: open }} onPress={go} {...longPress(options)} {...rowHover}
      style={({ pressed }) => [ui.row, open && { backgroundColor: color.ink + '14' }, pressed && styles.pressed]}>
      {type === 'folder' ? <FolderCover folder={item} lists={library.lists} tracksById={tracksById} size={coverSize} />
        : type === 'playlist' ? <PlaylistCover list={item} tracksById={tracksById} size={coverSize} radius={6} />
          : type === 'album' ? <Artwork track={item} size={coverSize} radius={6} /> : <CreatorAvatar creator={item} size={coverSize} />}
      <View style={styles.grow}>
        <Text numberOfLines={1} style={[ui.title, { color: open ? color.accent : color.ink }]}>{title}</Text>
        <Text numberOfLines={1} style={[ui.detail, { color: color.soft }]}>{detail}</Text>
      </View>
      {pinned ? <Feather accessible={false} name="bookmark" size={13} color={color.accent} /> : null}
    </Pressable>
  );
});

/** A row that is an action and not something saved. */
function QuietRow({ icon, title, detail, tint, onPress }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} onPress={onPress} {...rowHover} style={({ pressed }) => [ui.row, pressed && styles.pressed]}>
      <View style={[ui.tile, { backgroundColor: tint ?? color.wash }]}><Feather accessible={false} name={icon} size={18} color={tint ? color.onAccent : color.ink} /></View>
      <View style={styles.grow}>
        <Text numberOfLines={1} style={[ui.title, { color: color.ink }]}>{title}</Text>
        {detail ? <Text numberOfLines={1} style={[ui.detail, { color: color.soft }]}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

const rowKey = row => row.type + row.item.id;

/**
 * The side of the window of a computer: the sections of the app and, under them, the whole library at one click. `route` is the
 * page that is open, which is marked there, and `foot` the space under it.
 */
export const DeskSidebar = React.memo(function DeskSidebar({ tab, onSelect, library, savedCount, tracksById, nav, editable, route, width, top, foot, onTheme }) {
  const { color, styles } = useFolioTheme();
  const rows = useMemo(() => rowsOf(library), [library]);
  const openId = route?.id ?? route?.entry?.id;
  return (
    <View style={[ui.side, { width, paddingTop: Math.max(12, top - 30), paddingBottom: Math.max(spacing.sm, foot), borderColor: color.line }]}>
      <View style={ui.brand}><Brand /></View>
      <Navigation tab={route?.type === 'settings' ? null : tab} onSelect={onSelect} side />
      <View style={[ui.rule, { backgroundColor: color.line }]} />
      <View style={ui.head}>
        <Text accessibilityRole="header" style={[ui.heading, { color: color.soft }]}>Tu biblioteca</Text>
        <IconButton icon="download" iconSize={17} size={32} tint={color.soft} label="Importar playlist" disabled={!editable} onPress={() => nav.showDialog('import')} />
        <IconButton icon="plus" iconSize={20} size={32} tint={color.soft} label="Nueva playlist" disabled={!editable} onPress={() => nav.showDialog('create')} />
      </View>
      <FlatList data={rows} keyExtractor={rowKey} style={styles.grow} contentContainerStyle={ui.list} initialNumToRender={14} windowSize={5}
        ListHeaderComponent={<QuietRow icon="heart" tint={color.accent} title="Canciones" detail={savedCount ? `${savedCount} ${savedCount === 1 ? 'favorita' : 'favoritas'}` : 'Tus favoritas'}
          onPress={() => nav.openLibrarySection('Canciones')} />}
        ListEmptyComponent={<>
          <QuietRow icon="plus" title="Crear playlist" detail="Con las canciones que quieras" onPress={() => nav.showDialog('create')} />
          <QuietRow icon="download" title="Importar playlist" detail="Desde un enlace o un archivo" onPress={() => nav.showDialog('import')} />
          <QuietRow icon="folder-plus" title="Añadir archivos" detail="La música de tu ordenador" onPress={() => nav.openLibrarySection('Archivos')} />
        </>}
        renderItem={({ item }) => <LibraryRow row={item} open={item.item.id === openId} library={library} tracksById={tracksById} nav={nav} />} />
      <View style={ui.actions}>
        <IconButton icon="settings" iconSize={19} size={38} label="Ajustes" tint={route?.type === 'settings' ? color.accent : color.soft} onPress={() => nav.openSettings()} />
        <ThemeToggle tint={color.soft} onChange={onTheme} disabled={!editable} />
      </View>
    </View>
  );
});

const ui = StyleSheet.create({
  side: { borderEndWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.sm },
  brand: { paddingHorizontal: spacing.sm },
  rule: { height: StyleSheet.hairlineWidth, marginTop: spacing.md, marginHorizontal: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: spacing.md, paddingEnd: 2, minHeight: 44, marginTop: spacing.xs },
  heading: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  list: { paddingBottom: spacing.md, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.sm, borderRadius: corner.md, borderCurve: 'continuous' },
  title: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  detail: { fontSize: 12, lineHeight: 16 },
  tile: { width: coverSize, height: coverSize, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, paddingHorizontal: spacing.xs },
});
