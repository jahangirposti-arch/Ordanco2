import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ActionButton, BackButton, EmptyState, PlayButton, RoundAction } from '../components/Controls.js';
import { longPress } from '../components/longPress.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, spacing } from '../theme/tokens.js';

/**
 * The square that stands for a folder of playlists, in Biblioteca and on its page: the covers of its first four
 * playlists in a mosaic (one fills it), with a folder mark in the corner so it never reads as a playlist.
 */
export function FolderCover({ folder, lists, tracksById, size }) {
  const { color } = useFolioTheme();
  const inside = folder.ids.map(id => lists.find(list => list.id === id)).filter(Boolean).slice(0, 4);
  const half = size / 2;
  // Two playlists share the square in halves; with three, the first takes the left half and the others its right.
  const tall = index => inside.length === 2 || (inside.length === 3 && index === 0);
  const mark = Math.max(18, Math.round(size * .24));
  return (
    <View style={[ui.cover, { width: size, height: size, backgroundColor: color.wash }]}>
      {inside.length ? <View style={ui.mosaic}>
        {inside.map((list, index) => inside.length === 1 ? <PlaylistCover key={list.id} list={list} tracksById={tracksById} size={size} radius={0} />
          : tall(index) ? (
            <View key={list.id} style={{ width: half, height: size, overflow: 'hidden' }}>
              <View style={{ marginStart: -half / 2 }}><PlaylistCover list={list} tracksById={tracksById} size={size} radius={0} /></View>
            </View>
          ) : <PlaylistCover key={list.id} list={list} tracksById={tracksById} size={half} radius={0} />)}
      </View> : <Feather accessible={false} name="folder" size={Math.round(size * .36)} color={color.soft} />}
      {inside.length ? <View style={[ui.mark, { width: mark, height: mark, borderRadius: mark * .3, backgroundColor: color.paper }]}>
        <Feather accessible={false} name="folder" size={Math.round(mark * .58)} color={color.ink} />
      </View> : null}
    </View>
  );
}

/** A folder of playlists: what it holds, playing every song of them, and its menu. */
export function FolderScreen({ folder, lists, tracksById, nav, editable, layout, onBack, sheet }) {
  const { color, styles } = useFolioTheme();
  const playlists = useMemo(() => folder.ids.map(id => lists.find(list => list.id === id)).filter(Boolean), [folder.ids, lists]);
  const songs = useMemo(() => uniqueRecordings(playlists.flatMap(list => list.ids.map(id => tracksById.get(id))).filter(track => track?.title)),
    [playlists, tracksById]);
  const count = playlists.length;
  const openMenu = () => nav.showDialog('folder', sheet);
  return (
    <>
      <BackButton onPress={onBack} label="Biblioteca" />
      <View style={ui.hero}>
        <FolderCover folder={folder} lists={lists} tracksById={tracksById} size={layout?.wide ? 180 : 152} />
        <Text style={styles.overline}>Carpeta</Text>
        <Text accessibilityRole="header" style={[styles.title, ui.centered]}>{folder.title}</Text>
        <Text style={[styles.muted, ui.centered]}>{`${count} ${count === 1 ? 'playlist' : 'playlists'} · ${songs.length} ${songs.length === 1 ? 'canción' : 'canciones'}`}</Text>
      </View>
      <View style={ui.actions}>
        <RoundAction icon="shuffle" label="Reproducir la carpeta en orden aleatorio" disabled={!songs.length} onPress={() => nav.shufflePlay(songs)} />
        <PlayButton label="Reproducir todas las canciones de la carpeta" disabled={!songs.length} onPress={() => nav.play(songs[0], songs)} />
        <RoundAction icon="more-horizontal" label="Más opciones de la carpeta" onPress={openMenu} />
      </View>
      {playlists.map(list => {
        const detail = `${list.ids.length} ${list.ids.length === 1 ? 'canción' : 'canciones'}`;
        return (
          <Pressable key={list.id} accessibilityRole="button" accessibilityLabel={`Abrir ${list.title}, ${detail}`} onPress={() => nav.openPlaylist(list.id)} {...longPress(() => nav.showEntryMenu(list))}
            style={({ pressed }) => [styles.trackRow, styles.creatorRow, pressed && styles.pressed]}>
            <PlaylistCover list={list} tracksById={tracksById} size={52} />
            <View style={styles.grow}>
              <Text style={styles.trackTitle} numberOfLines={1}>{list.title}</Text>
              <Text style={styles.muted} numberOfLines={1}>{['Playlist', detail].join(' · ')}</Text>
            </View>
            <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
          </Pressable>
        );
      })}
      {!count ? (
        <EmptyState icon="folder" title="Carpeta vacía" text="Añade playlists aquí o con «Mover a una carpeta» en su menú.">
          <ActionButton icon="plus" strong disabled={!editable} onPress={() => nav.showDialog('folder-add', sheet)}>
            Añadir playlists
          </ActionButton>
        </EmptyState>
      ) : (
        <View style={styles.spaceAbove}>
          <ActionButton icon="plus" disabled={!editable} onPress={() => nav.showDialog('folder-add', sheet)}>Añadir playlists</ActionButton>
        </View>
      )}
    </>
  );
}

const ui = StyleSheet.create({
  cover: { borderRadius: corner.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  mosaic: { ...StyleSheet.absoluteFillObject, flexDirection: 'column', flexWrap: 'wrap' },
  mark: { position: 'absolute', end: 6, bottom: 6, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  centered: { textAlign: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, marginTop: spacing.xl, marginBottom: spacing.lg },
});
