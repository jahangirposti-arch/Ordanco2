import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { usePageArrived } from '../components/arrival.js';
import { ActionButton, BackButton, EmptyState, GlassButton } from '../components/Controls.js';
import { CoverTile } from '../components/CoverShelf.js';
import { CoverHeading, CoverPage, PictureTheme, TopActions } from '../components/ImmersivePage.js';
import { PageAction, PageActions, SmartShuffle } from '../components/PageActions.js';
import { FolderCover, folderTone, insideFolder } from '../library/FolderCover.js';
import { PlaylistCover, playlistTone } from '../library/PlaylistCover.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { usePrepareFirst } from '../playback/usePrepareFirst.js';
import { useFolioTheme } from '../theme/appearance.js';
import { coverGrid } from '../theme/layout.js';
import { spacing } from '../theme/tokens.js';

const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

// The rows of covers there is room for in the screen, under the head of the page.
const firstRows = 2;

/** Its playlists as covers, each opening its page from its own. */
function Playlists({ playlists, tracksById, layout, nav }) {
  const { columns, size } = coverGrid(layout);
  const arrived = usePageArrived();
  return (
    <View style={ui.grid}>
      {(arrived ? playlists : playlists.slice(0, columns * firstRows)).map((list, index) => {
        const detail = plural(list.ids.length, 'canción', 'canciones');
        return (
          <View key={list.id} style={[ui.cell, { marginEnd: (index + 1) % columns ? spacing.md : 0 }]}>
            <CoverTile opens tone={() => playlistTone(list, tracksById)} title={list.title} detail={detail} size={size} label={`Abrir ${list.title}, ${detail}`}
              onPress={() => nav.openPlaylist(list.id)} onLongPress={() => nav.showEntryMenu(list)} cover={<PlaylistCover list={list} tracksById={tracksById} size={size} />} />
          </View>
        );
      })}
    </View>
  );
}

/**
 * A folder of playlists: what it holds, playing every song of them, and its menu. Edge to edge in the colours of its first cover
 * (`immersive`), as the page of a playlist, with a plain header elsewhere.
 */
export function FolderScreen({ folder, lists, tracksById, nav, editable, layout, onDeleted, immersive, frame, bottomInset }) {
  const { styles } = useFolioTheme();
  const playlists = useMemo(() => insideFolder(folder, lists), [folder, lists]);
  const songs = useMemo(() => uniqueRecordings(playlists.flatMap(list => list.ids.map(id => tracksById.get(id))).filter(track => track?.title)),
    [playlists, tracksById]);
  usePrepareFirst(nav, songs[0]);
  const meta = [plural(playlists.length, 'playlist', 'playlists'), songs.length ? plural(songs.length, 'canción', 'canciones') : null].filter(Boolean).join(' · ');
  const addPlaylists = () => nav.showDialog('folder-add', { folderId: folder.id });
  const options = <GlassButton icon="more-horizontal" label="Opciones de la carpeta" onPress={() => nav.showFolderMenu(folder, { onDeleted })} />;
  const buttons = (
    <PageActions of="la carpeta" tracks={songs} nav={nav} plain={layout.wide ? 'start' : immersive ? undefined : 'center'} picture={immersive ? undefined : folderTone(folder, lists, tracksById)}>
      <SmartShuffle tracks={songs} nav={nav} />
      <PageAction icon="add" label="Añadir playlists" disabled={!editable} onPress={addPlaylists} />
    </PageActions>
  );
  const body = playlists.length ? <Playlists playlists={playlists} tracksById={tracksById} layout={layout} nav={nav} /> : (
    <EmptyState icon="folder" title="Carpeta vacía" text="Añade playlists aquí o con «Mover a una carpeta» en su menú.">
      <ActionButton icon="plus" strong disabled={!editable} onPress={addPlaylists}>Añadir playlists</ActionButton>
    </EmptyState>
  );
  if (immersive) {
    return (
      <PictureTheme enabled {...folderTone(folder, lists, tracksById)}>
        <CoverPage layout={layout} onBack={nav.goBack} backLabel="Biblioteca" frame={frame} bottomInset={bottomInset} title={folder.title}
          cover={size => <FolderCover folder={folder} lists={lists} tracksById={tracksById} size={size} radius={0} marked={false} />}
          heading={<CoverHeading title={folder.title} meta={['Carpeta', meta].join(' · ')}>{playlists.length ? buttons : null}</CoverHeading>}
          actions={<TopActions>{options}</TopActions>}>
          {body}
        </CoverPage>
      </PictureTheme>
    );
  }
  return (
    <>
      <View style={ui.bar}><BackButton onPress={nav.goBack} label="Biblioteca" />{options}</View>
      <View style={ui.hero}>
        <FolderCover folder={folder} lists={lists} tracksById={tracksById} size={layout.wide ? 180 : 152} />
        <Text style={styles.overline}>Carpeta</Text>
        <Text accessibilityRole="header" style={[styles.title, ui.centered]}>{folder.title}</Text>
        <Text style={[styles.muted, ui.centered]}>{meta}</Text>
      </View>
      {playlists.length ? <View style={ui.actions}>{buttons}</View> : null}
      {body}
    </>
  );
}

const ui = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  hero: { alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  centered: { textAlign: 'center' },
  actions: { alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md },
  cell: { marginBottom: spacing.lg },
});
