import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { splitTitle } from '../catalog/cleanTitle.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { corner, fallbackCover, spacing } from '../theme/tokens.js';
import { Artwork, ArtworkCollage, CreatorAvatar, artworkTone } from './Artwork.js';
import { Filters, IconButton, PlayButton, SectionHeader, TextButton } from './Controls.js';
import { CoverTile } from './CoverShelf.js';
import { PlayingBars } from './PlayingBars.js';
import { longPress } from './longPress.js';
import { PressableScale } from './motion.js';

/**
 * The building blocks of a Spotify-like Home made of YouTube Music: mixed shelves of songs, albums, playlists
 * and artists, the paged grid of quick picks, the shortcut tiles at the top, mood chips, artist radios and the
 * coloured grid of moods and genres.
 */
export const isArtistEntry = entry => /^UC[\w-]{10,}$/.test(entry?.id ?? '') || (!entry?.kind && Boolean(entry?.name) && !entry?.title);
export const isSongEntry = entry => Boolean(youtubeVideoId(entry));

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

/** Quick picks: songs as compact rows, four to a column, in columns that page sideways. */
function SongGrid({ songs, layout, nav }) {
  const { styles, color } = useFolioTheme();
  const edge = useShelfEdge();
  const columnWidth = Math.round(Math.min(layout.contentWidth * .86, 420));
  const columns = [];
  for (let index = 0; index < songs.length; index += 4) columns.push(songs.slice(index, index + 4));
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
export function SongList({ songs, nav, currentId, playing, largeText }) {
  const { styles, color } = useFolioTheme();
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

/** Spotify's shortcut tiles: what you come back to most, two to a row at the top of Home (three on a tablet). */
export function ShortcutGrid({ entries, layout, nav }) {
  const { styles, color } = useFolioTheme();
  if (entries.length < 2) return null;
  const columns = layout.largeText ? 1 : layout.contentWidth >= 700 ? 3 : 2;
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  const songs = entries.filter(isSongEntry);
  const open = opener(nav, songs);
  // Full rows only: a lone tile at the end reads as a gap.
  const shown = entries.slice(0, 6);
  if (shown.length > columns) shown.length -= shown.length % columns;
  return (
    <View style={ui.shortcuts}>
      {shown.map(entry => (
        <PressableScale key={entry.id} accessibilityRole="button" style={{ width }}
          accessibilityLabel={(isSongEntry(entry) ? 'Reproducir ' : 'Abrir ') + (entry.title ?? entry.name)} onPress={() => open(entry)} {...longPress(() => nav.showEntryMenu(entry))}>
          {/* Content, not a control: a quiet solid tile. Glass stays for what floats above the content. */}
          <View style={[ui.shortcut, { backgroundColor: color.listFill, borderRadius: corner.md, borderCurve: 'continuous' }]}>
            {isArtistEntry(entry) ? <CreatorAvatar creator={entry} size={52} /> : <Artwork track={entry} size={52} radius={corner.sm} />}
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

/** "Hecho para ti": Daylist, Descubrimiento semanal and Radar de novedades, each a collage of its covers. */
export function MadeForYou({ playlists, layout, nav }) {
  const { styles } = useFolioTheme();
  const edge = useShelfEdge();
  if (!playlists.length) return null;
  const size = layout.shelfArtSize;
  const header = <SectionHeader title="Hecho para ti" caption="Playlists que se renuevan solas con lo que escuchas" />;
  // A single playlist reads as one wide row instead of a lone tile in an empty shelf.
  if (playlists.length === 1) {
    const [item] = playlists;
    return (
      <>
        {header}
        <PressableScale accessibilityRole="button" accessibilityLabel={`Abrir ${item.title}`} onPress={() => nav.openMix(item)} {...longPress(() => nav.showEntryMenu(item))} style={ui.wideMix}>
          <ArtworkCollage tracks={item.tracks} size={96} />
          <View style={styles.grow}>
            <Text style={[styles.trackTitle, ui.wideMixTitle]} numberOfLines={layout.largeText ? undefined : 2}>{item.title}</Text>
            <Text style={styles.muted} numberOfLines={layout.largeText ? undefined : 2}>{`${item.kind}, ${item.tracks.length} canciones`}</Text>
          </View>
          <PlayButton size={44} label={`Reproducir ${item.title}`} onPress={() => nav.play(item.tracks[0], item.tracks)} />
        </PressableScale>
      </>
    );
  }
  return (
    <>
      {header}
      <FlatList horizontal data={playlists} keyExtractor={playlist => playlist.id} showsHorizontalScrollIndicator={false}
        style={edge.style} contentContainerStyle={[ui.shelf, edge.content]}
        renderItem={({ item }) => (
          <CoverTile opens tone={() => artworkTone(item.artwork?.[0] ?? item.tracks[0])} title={item.title} detail={`${item.kind} · ${item.tracks.length} canciones`} size={size} label={`Abrir ${item.title}`}
            onPress={() => nav.openMix(item)} onLongPress={() => nav.showEntryMenu(item)} cover={<ArtworkCollage tracks={item.tracks} size={size} />} />
        )} />
    </>
  );
}

/** "Radios de tus artistas": each card starts the artist's YouTube Music radio. */
export function ArtistRadios({ artists, layout, nav }) {
  const { color, styles } = useFolioTheme();
  const edge = useShelfEdge();
  if (!artists.length) return null;
  const size = layout.shelfArtSize;
  return (
    <>
      <SectionHeader title="Radios de tus artistas" />
      <FlatList horizontal data={artists} keyExtractor={artist => artist.id} showsHorizontalScrollIndicator={false}
        style={edge.style} contentContainerStyle={[ui.shelf, edge.content]} initialNumToRender={4} windowSize={3}
        renderItem={({ item }) => (
          <CoverTile title={item.name} detail="y artistas parecidos" size={size} label={`Reproducir la radio de ${item.name}`}
            onPress={() => nav.playRadio({ artistId: item.id, name: item.name })} onLongPress={() => nav.showEntryMenu(item)} cover={(
              <View style={[ui.radioCover, { width: size, height: size, backgroundColor: color.dark }]}>
                <CreatorAvatar creator={item} size={Math.round(size * .74)} />
                <View style={[ui.radioBadge, { backgroundColor: heroColor.button }]}>
                  <Feather accessible={false} name="radio" size={13} color={heroColor.buttonText} />
                  <Text style={[styles.faint, { color: heroColor.buttonText, fontWeight: '600' }]}>Radio</Text>
                </View>
              </View>
            )} />
        )} />
    </>
  );
}

/**
 * "Ánimos y géneros": YouTube Music's categories, each opening its playlists. Their colour stays as a spine on
 * a quiet tile, like records on a shelf, so thirty saturated blocks never fight the covers around them.
 */
export function MoodGrid({ moods, layout, nav }) {
  const { styles, color } = useFolioTheme();
  const [expanded, setExpanded] = useState(false);
  if (!moods.length) return null;
  const columns = layout.largeText ? 1 : 2;
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  const shown = expanded ? moods : moods.slice(0, 8);
  return (
    <>
      <SectionHeader title="Ánimos y géneros" caption="Playlists para cada momento" />
      <View style={ui.shortcuts}>
        {shown.map(mood => (
          <PressableScale key={mood.browseId + mood.params} accessibilityRole="button" accessibilityLabel={'Abrir ' + mood.title}
            style={{ width }} onPress={() => nav.openShelves(mood)}>
            <View style={[ui.mood, { backgroundColor: color.wash }]}>
              {/* The spine takes a hue of the identity, not the catalogue's own colour for the mood. */}
              <View style={[ui.moodSpine, { backgroundColor: fallbackCover(mood).edge }]} />
              <Text style={[styles.trackTitle, ui.moodTitle]} numberOfLines={2}>{mood.title}</Text>
            </View>
          </PressableScale>
        ))}
      </View>
      {moods.length > 8 ? <TextButton onPress={() => setExpanded(value => !value)}>{expanded ? 'Ver menos' : `Ver los ${moods.length}`}</TextButton> : null}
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
  shortcut: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 4, paddingEnd: spacing.sm },
  shortcutTitle: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: '600' },
  chipRow: { marginBottom: spacing.lg },
  radioCover: { borderRadius: corner.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  radioBadge: { position: 'absolute', left: spacing.sm, bottom: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: corner.round },
  wideMix: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  wideMixTitle: { fontWeight: '700', fontSize: 17, lineHeight: 22 },
  mood: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingEnd: spacing.md, borderRadius: corner.md,
    borderCurve: 'continuous', overflow: 'hidden' },
  moodSpine: { alignSelf: 'stretch', width: 6 },
  moodTitle: { flex: 1, fontWeight: '700' },
});
