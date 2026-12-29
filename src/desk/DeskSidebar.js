import React, { memo, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { deskTabs } from '../app/tabList.js';
import { Artwork, CreatorAvatar } from '../components/Artwork.js';
import { longPress } from '../components/longPress.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { showCreateMenu } from '../library/createMenu.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { FolderCover } from '../screens/FolderScreen.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { DeskKey, keyRadius } from './DeskKey.js';
import { deskStore, sideLimits } from './deskStore.js';
import { libraryRows } from './libraryRows.js';

const coverSize = 40;
// It answers the pointer whole (desktop/bridge/surface.js), and takes the songs that are dropped on it (songDrag.js).
const hovers = drop => ({ dataSet: { row: '', ...(drop ? { drop } : null) } });

const LibraryRow = memo(function LibraryRow({ row, open, folded, lists, tracksById, nav, onUnfold, onPlay }) {
  const { color, styles } = useFolioTheme();
  const { type, item, title, detail, pinned, inside } = row;
  const go = () => {
    if (type === 'folder') nav.openFolder(item.id);
    else if (type === 'playlist') nav.openPlaylist(item.id);
    else if (type === 'album') (item.kind === 'mb-album' ? nav.openMusicBrainz : nav.openCollection)(item);
    else (item.kind === 'mb-artist' ? nav.openMusicBrainz : nav.openCreator)(item);
  };
  const options = () => (type === 'folder' ? nav.showDialog('folder', nav.folderSheet(item)) : nav.showEntryMenu(item));
  return (
    <View {...hovers(type === 'playlist' ? 'playlist:' + item.id : undefined)} style={[ui.row, folded && ui.rowFolded, inside && !folded && ui.inside, open && { backgroundColor: color.ink + '14' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={folded ? title : `Abrir ${title}, ${detail}`} accessibilityState={{ selected: open }} onPress={go} {...longPress(options)} {...{ dataSet: { rowtap: '' } }}
        style={({ pressed }) => [ui.rowTap, pressed && styles.pressed]}>
        {type === 'folder' ? <FolderCover folder={item} lists={lists} tracksById={tracksById} size={coverSize} />
          : type === 'playlist' ? <PlaylistCover list={item} tracksById={tracksById} size={coverSize} radius={6} />
            : type === 'album' ? <Artwork track={item} size={coverSize} radius={6} /> : <CreatorAvatar creator={item} size={coverSize} />}
        {folded ? null : <View style={styles.grow}>
          <Text numberOfLines={1} style={[ui.title, { color: open ? color.accent : color.ink }]}>{title}</Text>
          <Text numberOfLines={1} style={[ui.detail, { color: color.soft }]}>{detail}</Text>
        </View>}
        {pinned && !folded ? <Feather accessible={false} name="bookmark" size={12} color={color.accent} /> : null}
      </Pressable>
      {folded ? null : type === 'folder' ? <DeskKey icon={row.open ? 'chevron-down' : 'chevron-right'} iconSize={16} size={26} label={row.open ? `Plegar ${title}` : `Desplegar ${title}`} onPress={() => onUnfold(item.id)} />
        : <View {...{ dataSet: { onhover: '' } }}><DeskKey set="ionicons" icon="play" iconSize={14} size={26} tint={color.ink} label={`Reproducir ${title}`} onPress={() => onPlay(item)} /></View>}
    </View>
  );
});

/**
 * The sections of the app, one under the other. The last one is the library, with `create` at its end, and what it holds comes under it.
 * It opens with the songs, and the ones that are dropped on it are favourites from then on.
 */
function Sections({ tab, folded, create, onSelect }) {
  const { color, styles } = useFolioTheme();
  return (
    <View accessibilityRole="tablist" style={ui.sections}>
      {deskTabs.map(({ id, label, symbol }) => {
        const selected = id === tab;
        return <View key={id} style={ui.sectionPlace} {...(id === 'library' ? takesSongs : null)}>
          <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={() => onSelect(id)}
            style={({ pressed }) => [ui.section, folded && ui.rowFolded, selected && { backgroundColor: color.ink + '14' }, pressed && styles.pressed]}>
            <Ionicons accessible={false} name={/** @type {any} */ (selected ? symbol : symbol + '-outline')} size={18} color={selected ? color.accent : color.soft} />
            {folded ? null : <Text numberOfLines={1} style={[ui.sectionText, { color: selected ? color.accent : color.ink }, selected && ui.strong]}>{label}</Text>}
          </Pressable>
          {id === 'library' && !folded ? <View style={ui.create}>{create}</View> : null}
        </View>;
      })}
    </View>
  );
}

const edge = /** @type {const} */ ({ position: 'absolute', top: 0, bottom: 8, insetInlineEnd: 0, width: 8, zIndex: 4, cursor: 'col-resize', touchAction: 'none' });

/** The edge of the library, which is dragged to make it wider or narrower. Two clicks leave it as it comes. */
function Edge({ width, folded }) {
  const from = useRef(/** @type {{ x: number, width: number } | null} */ (null));
  const drag = {
    onPointerDown: event => {
      if (event.button !== 0) return;
      event.preventDefault();
      from.current = { x: event.clientX, width };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: event => {
      if (!from.current) return;
      const next = from.current.width + event.clientX - from.current.x;
      if (next < sideLimits.folds) deskStore.set({ folded: true });
      else deskStore.set({ folded: false, side: next });
    },
    onPointerUp: event => {
      from.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
    },
    onDoubleClick: () => deskStore.set({ folded: false, side: 0 }),
  };
  return <div aria-hidden="true" {...drag} data-edge={folded ? 'folded' : ''} style={edge} />;
}

const takesSongs = { dataSet: { drop: 'saved' } };
const rowKey = row => (row.inside ? 'in:' : '') + row.type + row.item.id;

/**
 * The side of the window of a computer: the sections of the app and, under the last one, all there is in the library at one click.
 * Songs are dropped on its playlists, on Biblioteca to keep them and on its «+» to make another playlist. `route` is the page that is open, which is marked there.
 * Folded, only its icons and its covers are left.
 */
export const DeskSidebar = React.memo(function DeskSidebar({ tab, onSelect, library, tracksById, nav, editable, route, width, folded, onTheme, onPlay }) {
  const { color, styles } = useFolioTheme();
  const [open, setOpen] = useState(() => new Set());
  // The library is another one with every song that plays, for its history and its figures: what is seen here is not.
  const { lists, folders, savedAlbums, followedArtists, preferences: { pinned } } = library;
  const rows = useMemo(() => libraryRows({ lists, folders, savedAlbums, followedArtists, preferences: { pinned } }, open), [lists, folders, savedAlbums, followedArtists, pinned, open]);
  const openId = route?.id ?? route?.entry?.id;
  const unfold = id => setOpen(previous => {
    const next = new Set(previous);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const create = <DeskKey icon="plus" iconSize={18} size={folded ? 32 : 28} label="Crear o añadir" disabled={!editable} onPress={() => showCreateMenu({ nav, onFiles: nav.addFiles, imports: true })}
    more={{ dataSet: { drop: 'new' } }} />;
  return (
    <View style={[ui.side, { width }]}>
      <Sections tab={route?.type === 'settings' ? null : tab} folded={folded} create={create} onSelect={onSelect} />
      <View style={[ui.rule, { backgroundColor: alpha(color.ink, .1) }]} />
      <FlatList data={rows} keyExtractor={rowKey} style={styles.grow} contentContainerStyle={ui.list} initialNumToRender={18} windowSize={5}
        ListEmptyComponent={folded ? null : <Text style={[ui.none, { color: color.soft }]}>Aquí estarán tus playlists, tus álbumes y tus artistas. Con el botón + creas o importas la primera.</Text>}
        renderItem={({ item }) => <LibraryRow row={item} open={item.item.id === openId} folded={folded} lists={lists} tracksById={tracksById} nav={nav} onUnfold={unfold} onPlay={onPlay} />} />
      <View style={[ui.actions, folded && ui.actionsFolded]}>
        {folded ? create : null}
        <DeskKey icon="settings" iconSize={17} size={32} label="Ajustes (Ctrl + ,)" on={route?.type === 'settings'} onPress={() => nav.openSettings()} />
        <ThemeToggle tint={color.soft} onChange={onTheme} disabled={!editable} />
      </View>
      <Edge width={width} folded={folded} />
    </View>
  );
});

const ui = StyleSheet.create({
  side: { paddingHorizontal: 8, paddingBottom: 6 },
  sections: { gap: 1, paddingTop: 2 },
  sectionPlace: { borderRadius: keyRadius },
  section: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 34, paddingHorizontal: 10, borderRadius: keyRadius },
  sectionText: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '500' },
  strong: { fontWeight: '700' },
  rule: { height: 1, marginVertical: 8, marginHorizontal: 8 },
  create: { position: 'absolute', end: 3, top: 3 },
  list: { paddingBottom: 12, gap: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingEnd: 6, borderRadius: keyRadius },
  rowTap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingStart: 8 },
  rowFolded: { justifyContent: 'center', paddingHorizontal: 0, paddingEnd: 0 },
  inside: { marginStart: 18 },
  title: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  detail: { fontSize: 11.5, lineHeight: 15 },
  none: { fontSize: 12, lineHeight: 17, paddingHorizontal: 10, paddingVertical: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 2, paddingTop: 4 },
  actionsFolded: { flexDirection: 'column' },
});
