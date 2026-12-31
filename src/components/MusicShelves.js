import React, { use, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { splitTitle } from '../catalog/cleanTitle.js';
import { remoteCatalogId } from '../catalog/remoteCatalog.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useWarmTone } from '../theme/pictureTone.js';
import { heroColor } from '../theme/styles.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { artworkRadius, corner, spacing } from '../theme/tokens.js';
import { Artwork, ArtworkCollage, CreatorAvatar, artworkTone } from './Artwork.js';
import { Filters, IconButton, PlayButton, SectionHeader, TextButton } from './Controls.js';
import { columnsFor } from './Columns.js';
import { CoverTile } from './CoverShelf.js';
import { GenreTiles, genreColumns } from './GenreTiles.js';
import { PlayingBars } from './PlayingBars.js';
import { longPress } from './longPress.js';
import { PressableScale } from './motion.js';
import { useCoverLift } from './useCoverLift.js';

/**
 * The building blocks of a Spotify-like Home made of YouTube Music: mixed shelves of songs, albums, playlists
 * and artists, the paged grid of quick picks, the shortcut tiles at the top, mood chips, artist radios and the
 * coloured grid of moods and genres.
 */
export const isArtistEntry = entry => /^UC[\w-]{10,}$/.test(entry?.id ?? '') || (!entry?.kind && Boolean(entry?.name) && !entry?.title);
export const isSongEntry = entry => Boolean(youtubeVideoId(entry)) || remoteCatalogId(entry?.id) === 'deezer';

/** What tapping an entry does: a song plays with the rest of its shelf, an album or playlist opens, an artist too. */
function opener(nav, songs) {
  return entry => (isSongEntry(entry) ? nav.play(entry, songs) : isArtistEntry(entry) ? nav.openCreator(entry) : nav.openCollection(entry));
}

function entryDetail(entry) {
  if (isArtistEntry(entry)) return entry.subscribers ?? 'Artista';
  if (entry.kind === 'album') return [entry.typeLabel ?? 'Álbum', entry.releaseYear, entry.artist].filter(Boolean).join(' · ');
  if (entry.kind === 'playlist') return entry.artist ? 'Playlist · ' + entry.artist : 'Playlist';
  return entry.artist;
}

/** Quick picks: songs as compact rows, four to a column, in columns that page sideways. In the window of a computer as many whole columns as fit share its width. */
function SongGrid({ songs, layout, nav }) {
  const { styles, color } = useFolioTheme();
  const edge = useShelfEdge();
  const across = columnsFor(layout);
  const columnWidth = layout.desk ? Math.floor((layout.contentWidth - spacing.md * (across - 1)) / across) : Math.round(Math.min(layout.contentWidth * .86, 420));
  // Few of them are shorter columns, before there are fewer columns than there is room for.
  const tall = layout.desk ? Math.min(4, Math.ceil(songs.length / across)) : 4;
  const columns = [];
  for (let index = 0; index < songs.length; index += tall) columns.push(songs.slice(index, index + tall));
  return (
    <FlatList horizontal data={columns} keyExtractor={column => column[0].id} showsHorizontalScrollIndicator={false}
      snapToInterval={columnWidth + spacing.md} decelerationRate="fast" style={edge.style} contentContainerStyle={[ui.gridShelf, edge.content]}
      renderItem={({ item: column }) => (
        <View style={[ui.songColumn, { width: columnWidth }]}>
          {column.map(song => (
            <Pressable key={song.id} accessibilityRole="button" accessibilityLabel={`Reproducir ${song.title}, de ${song.artist}`}
              onPress={() => nav.play(song, songs)} {...longPress(() => nav.showTrackOptions(song))}
              style={({ pressed }) => [ui.songRow, pressed && styles.pressed]}>
              <Artwork track={song} size={52} />
              <View style={styles.grow}>
                <Text style={styles.trackTitle} numberOfLines={1}>{splitTitle(song.title).name}</Text>
                <Text style={styles.muted} numberOfLines={1}>{song.artist}</Text>
              </View>
              <Feather accessible={false} name="more-vertical" size={18} color={color.faint} />
            </Pressable>
          ))}
        </View>
      )} />
  );
}

/**
 * A short list of songs as rows, for the rhythm of Home between shelves of covers. The song that plays is marked
 * with the stylus icon and bold accent type, so it reads without colour too.
 */
export function SongList({ songs, nav, largeText }) {
  const { styles, color } = useFolioTheme();
  const now = use(NowPlaying);
  const currentId = now?.track?.id;
  const playing = Boolean(now?.playing);
  return songs.map(song => {
    const active = song.id === currentId;
    return (
      <Pressable key={song.id} accessibilityRole="button" accessibilityState={{ selected: active }}
        accessibilityLabel={`${active && playing ? 'Sonando: ' : 'Reproducir '}${song.title}, de ${song.artist}`}
        onPress={() => nav.play(song, songs)} {...longPress(() => nav.showTrackOptions(song))}
        style={({ pressed }) => [ui.songRow, pressed && styles.pressed]}>
        <View>
          <Artwork track={song} size={48} />
          {active ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.activeArt, { backgroundColor: color.scrim }]}>
            <PlayingBars playing={playing} size={18} tint="#FFFFFF" />
          </View> : null}
        </View>
        <View style={styles.grow}>
          <Text style={[styles.trackTitle, active && styles.activeTrackTitle]} numberOfLines={largeText ? undefined : 1}>{splitTitle(song.title).name}</Text>
          <Text style={styles.muted} numberOfLines={largeText ? undefined : 1}>{song.artist}</Text>
        </View>
        <IconButton icon="more-horizontal" iconSize={20} tint={color.soft} label={`Opciones de ${song.title}`} onPress={() => nav.showTrackOptions(song)} />
      </Pressable>
    );
  });
}

/** One YouTube Music shelf. Many songs become the quick-picks grid; artists show as round portraits. */
export function MusicShelf({ title, caption, entries, layout, nav, action, onAction }) {
  const edge = useShelfEdge();
  if (!entries?.length) return null;
  const songs = entries.filter(isSongEntry);
  const open = opener(nav, songs);
  const size = layout.shelfArtSize;
  const grid = songs.length === entries.length && songs.length >= 8;
  return (
    <>
      <SectionHeader title={title} caption={caption} action={action} onAction={onAction} />
      {grid ? <SongGrid songs={songs} layout={layout} nav={nav} /> : (
        <FlatList horizontal data={entries} keyExtractor={entry => entry.id} showsHorizontalScrollIndicator={false}
          style={edge.style} contentContainerStyle={[ui.shelf, edge.content]} initialNumToRender={4} windowSize={3}
          renderItem={({ item }) => {
            const artist = isArtistEntry(item);
            return (
              <CoverTile centered={artist} opens={!artist && !isSongEntry(item)} tone={isSongEntry(item) ? undefined : () => artworkTone(item)} title={item.title ?? item.name} detail={entryDetail(item)} size={size}
                label={(isSongEntry(item) ? 'Reproducir ' : artist ? 'Ver artista: ' : 'Abrir ') + (item.title ?? item.name)}
                onPress={() => open(item)} onLongPress={() => nav.showEntryMenu(item)}
                cover={artist ? <CreatorAvatar creator={item} size={size} /> : <Artwork track={item} size={size} />} />
            );
          }} />
      )}
    </>
  );
}

const shortcutSize = 50;
// In the window of a computer they are taller, in four rows at most, and none is narrower than this.
const deskShortcut = { size: 58, narrowest: 168, rows: 4 };

/** Spotify's shortcut tiles: what you come back to most, two to a row at the top of Home (three on a tablet, and as many as fit on a computer). The cover fills their side. */
export function ShortcutGrid({ entries, layout, nav }) {
  const { styles, color } = useFolioTheme();
  if (entries.length < 2) return null;
  const { desk } = layout;
  const tile = desk ? deskShortcut.size : shortcutSize;
  const fit = Math.max(1, Math.floor((layout.contentWidth + spacing.sm) / (deskShortcut.narrowest + spacing.sm)));
  const columns = layout.largeText ? 1 : desk ? Math.min(fit, 4, entries.length) : layout.contentWidth >= 700 ? 3 : 2;
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  const songs = entries.filter(isSongEntry);
  const open = opener(nav, songs);
  // Full rows only: a lone tile at the end reads as a gap.
  const shown = entries.slice(0, desk ? columns * deskShortcut.rows : 6);
  if (shown.length > columns) shown.length -= shown.length % columns;
  return (
    <View style={ui.shortcuts}>
      {shown.map(entry => (
        <PressableScale key={entry.id} accessibilityRole="button" style={{ width }}
          accessibilityLabel={(isSongEntry(entry) ? 'Reproducir ' : 'Abrir ') + (entry.title ?? entry.name)} onPress={() => open(entry)} {...longPress(() => nav.showEntryMenu(entry))}>
          {/* Content, not a control: a quiet solid tile. Glass stays for what floats above the content. */}
          <View style={[ui.shortcut, { minHeight: tile, backgroundColor: color.listFill }]}>
            {isArtistEntry(entry) ? <View style={ui.shortcutArtist}><CreatorAvatar creator={entry} size={tile - spacing.sm} /></View> : <Artwork track={entry} size={tile} radius={0} />}
            <Text style={[styles.trackTitle, ui.shortcutTitle]} numberOfLines={layout.largeText ? undefined : 2}>{entry.title ?? entry.name}</Text>
          </View>
        </PressableScale>
      ))}
    </View>
  );
}

/** "Todo" plus YouTube Music's moods (Relax, Fiesta, Entrenamiento…), as Spotify's filter chips. */
export function MoodChips({ chips, value, onChange }) {
  if (!chips.length) return null;
  const items = [{ id: '', label: 'Todo' }, ...chips.map(chip => ({ id: chip.params, label: chip.title }))];
  return (
    <View style={ui.chipRow}><Filters items={items} value={value ?? ''} onChange={id => onChange(id || null)} /></View>
  );
}

// The narrowest a card of "Hecho para ti" is on a computer.
const deskCard = 300;
// In one narrower than this the covers give way, or "Descubrimiento" would be cut in the middle of the word.
const roomyCard = 350;

/** One of them as a wide card, whose page comes out of its covers. */
function WideMix({ item, layout, nav, width, quiet }) {
  const { styles, color } = useFolioTheme();
  const collage = !layout.desk ? 96 : width < roomyCard ? 80 : 112;
  const cover = <ArtworkCollage tracks={item.tracks} size={collage} />;
  const { view, press } = useCoverLift({ cover, radius: artworkRadius(collage), onPress: () => nav.openMix(item) });
  const warm = useWarmTone();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Abrir ${item.title}`} onPress={press} onPressIn={() => warm(mixTone(item))} {...longPress(() => nav.showEntryMenu(item))}
      style={[ui.wideMix, layout.desk && { width, padding: spacing.sm, paddingEnd: spacing.lg, borderRadius: corner.lg, backgroundColor: color.listFill }]}>
      <View ref={view} collapsable={false}>{cover}</View>
      <View style={styles.grow}>
        <Text style={[styles.trackTitle, ui.wideMixTitle]} numberOfLines={layout.largeText ? undefined : 2}>{item.title}</Text>
        <Text style={styles.muted} numberOfLines={layout.largeText ? undefined : 2}>{`${item.kind}, ${item.tracks.length} canciones`}</Text>
      </View>
      {/* The page has one play button in ink already, for the wave: several more of them would all ask for the same. */}
      <PlayButton size={44} quiet={quiet} label={`Reproducir ${item.title}`} onPress={() => nav.play(item.tracks[0], item.tracks)} />
    </PressableScale>
  );
}

const mixTone = item => artworkTone(item.artwork?.[0] ?? item.tracks[0]);

/** "Hecho para ti": Daylist, Descubrimiento semanal and Radar de novedades, each a collage of its covers. */
export function MadeForYou({ playlists, layout, nav }) {
  const edge = useShelfEdge();
  if (!playlists.length) return null;
  const size = layout.shelfArtSize;
  const header = <SectionHeader title="Hecho para ti" caption="Playlists que se renuevan solas con lo que escuchas" />;
  // A single playlist reads as one wide row instead of a lone tile in an empty shelf. On a computer they all are wide cards, which fill the page from side to side.
  if (playlists.length === 1 || layout.desk) {
    const across = Math.min(playlists.length, Math.max(1, Math.floor((layout.contentWidth + spacing.md) / (deskCard + spacing.md))));
    const share = Math.floor((layout.contentWidth - spacing.md * (across - 1)) / across);
    // The one that would be left alone in the last row goes before the others, across the page: the first is the one for right now.
    const leads = across > 1 && playlists.length % across === 1;
    return (
      <>
        {header}
        <View style={ui.wideMixes}>
          {playlists.map((item, at) => <WideMix key={item.id} item={item} layout={layout} nav={nav} width={leads && at === 0 ? layout.contentWidth : share} quiet={playlists.length > 1} />)}
        </View>
      </>
    );
  }
  return (
    <>
      {header}
      <FlatList horizontal data={playlists} keyExtractor={playlist => playlist.id} showsHorizontalScrollIndicator={false}
        style={edge.style} contentContainerStyle={[ui.shelf, edge.content]}
        renderItem={({ item }) => (
          <CoverTile opens tone={() => mixTone(item)} title={item.title} detail={`${item.kind} · ${item.tracks.length} canciones`} size={size} label={`Abrir ${item.title}`}
            onPress={() => nav.openMix(item)} onLongPress={() => nav.showEntryMenu(item)} cover={<ArtworkCollage tracks={item.tracks} size={size} />} />
        )} />
    </>
  );
}

/** "Radios de tus artistas": each card starts the artist's YouTube Music radio. */
export function ArtistRadios({ artists, layout, nav }) {
  const { color } = useFolioTheme();
  const edge = useShelfEdge();
  if (!artists.length) return null;
  const size = layout.shelfArtSize;
  return (
    <>
      <SectionHeader title="Radios de tus artistas" caption="Lo suyo y lo de artistas parecidos, sin parar" />
      <FlatList horizontal data={artists} keyExtractor={artist => artist.id} showsHorizontalScrollIndicator={false}
        style={edge.style} contentContainerStyle={[ui.shelf, edge.content]} initialNumToRender={4} windowSize={3}
        renderItem={({ item }) => (
          <CoverTile title={item.name} size={size} label={`Reproducir la radio de ${item.name}`}
            onPress={() => nav.playRadio({ artistId: item.id, name: item.name })} onLongPress={() => nav.showEntryMenu(item)} cover={(
              <View style={[ui.radioCover, { width: size, height: size, backgroundColor: color.dark }]}>
                <CreatorAvatar creator={item} size={Math.round(size * .74)} />
                <View style={[ui.radioBadge, { backgroundColor: heroColor.button }]}>
                  <Feather accessible={false} name="radio" size={14} color={heroColor.buttonText} />
                </View>
              </View>
            )} />
        )} />
    </>
  );
}

/** "Ánimos y géneros": YouTube Music's categories, each opening its playlists. The first eight, or two rows of them on a computer, and the rest when asked for or when the page is for them (`whole`). Without its title where the page already says it. */
export function MoodGrid({ moods, layout, nav, whole = false, titled = true }) {
  const [expanded, setExpanded] = useState(false);
  if (!moods.length) return null;
  const few = layout.desk ? genreColumns(layout) * 2 : 8;
  const shown = expanded || whole ? moods : moods.slice(0, few);
  return (
    <>
      {titled ? <SectionHeader title="Ánimos y géneros" /> : null}
      <GenreTiles items={shown.map(mood => ({ id: mood.browseId + mood.params, title: mood.title }))} layout={layout} onOpen={at => nav.openShelves({ ...shown[at], look: at })} />
      {moods.length > few && !whole ? <TextButton onPress={() => setExpanded(value => !value)}>{expanded ? 'Ver menos' : `Ver los ${moods.length}`}</TextButton> : null}
    </>
  );
}

const ui = StyleSheet.create({
  shelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  gridShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  songColumn: { gap: spacing.xs },
  songRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 },
  activeArt: { alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  shortcut: { minHeight: shortcutSize, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingEnd: spacing.sm,
    borderRadius: corner.sm, borderCurve: 'continuous', overflow: 'hidden' },
  shortcutArtist: { padding: spacing.xs },
  shortcutTitle: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: '600' },
  chipRow: { marginBottom: spacing.lg },
  radioCover: { borderRadius: corner.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  radioBadge: { position: 'absolute', left: spacing.sm, bottom: spacing.sm, width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: corner.round },
  wideMixes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  wideMix: { flexGrow: 1, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  wideMixTitle: { fontWeight: '700', fontSize: 17, lineHeight: 22 },
});
