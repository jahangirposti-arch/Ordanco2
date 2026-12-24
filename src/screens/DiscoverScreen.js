import React, { use, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { splitTitle } from '../catalog/cleanTitle.js';
import { isYouTubeArtistId, isYouTubeCollectionId } from '../library/listeningLibrary.js';
import { useYouTubeHome } from '../library/useYouTubeHome.js';
import { useGenreShelves, useYouTubeMusicFeed } from '../library/useYouTubeMusicFeed.js';
import { chipsForGenres } from '../library/genreChips.js';
import { rankedListening } from '../library/listeningStats.js';
import { useAutoPlaylists } from '../library/useAutoPlaylists.js';
import { genreShelfTitles, homePlaylists, recentlyAdded } from '../library/homeShelves.js';
import { PlaylistCover, playlistTone } from '../library/PlaylistCover.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { AmbientLight } from '../components/AmbientLight.js';
import { Artwork, CreatorAvatar } from '../components/Artwork.js';
import { GlassButton, PlayButton, SectionHeader, TextButton } from '../components/Controls.js';
import { CoverShelf, CoverTile } from '../components/CoverShelf.js';
import { ArtistRadios, MadeForYou, MoodChips, MoodGrid, MusicShelf, ShortcutGrid, SongList } from '../components/MusicShelves.js';
import { WaveHero } from '../components/WaveHero.js';
import { useClock } from '../components/motion.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { GlassGroup, useFolioTheme } from '../theme/appearance.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { corner, spacing, type } from '../theme/tokens.js';

/**
 * Home, the same on iOS and Android. It leads with "Tu onda" (WaveHero): music at one touch, without choosing it. Under
 * it comes what is the listener's own, from any source, which is there at once and without a connection: shortcuts to
 * what they save and play, and their playlists. What it suggests comes after that, only from YouTube Music, so that what
 * arrives late never moves what was already there: playlists that renew themselves, songs like the last one, radios,
 * artists and theirs, new albums and singles and, for someone new, what everyone listens to. Mood chips filter it all.
 * To look through the other catalogs (Audius, radio, bundled recordings, your files) there are Search and Library.
 */

function greetingFor(hour) {
  if (hour >= 5 && hour < 13) return ['Buenos', 'días'];
  if (hour >= 13 && hour < 21) return ['Buenas', 'tardes'];
  return ['Buenas', 'noches'];
}

const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' });

/** The mono line over the greeting: "mié 9 dic · tarde" (set in capitals by the kicker style). */
function dateLine(now, hour) {
  const part = hour >= 5 && hour < 13 ? 'mañana' : hour >= 13 && hour < 21 ? 'tarde' : 'noche';
  const date = dayFormat.format(new Date(now)).replace(/[.,]/g, '').replace(/\s+/g, ' ');
  return `${date} · ${part}`;
}

/** The cover of what plays lights the page, or that of the last song when nothing does. */
function HomeLight({ track }) {
  return <AmbientLight track={use(NowPlaying)?.track ?? track} />;
}

/** The song that was left halfway, for when there is nothing in the player to go on with. */
function ContinueRow({ track, onResume, largeText }) {
  const { styles, color } = useFolioTheme();
  const now = use(NowPlaying);
  if (!track || now?.track) return null;
  return (
    <View style={[ui.resume, { backgroundColor: color.listFill }]}>
      <Artwork track={track} size={48} />
      <View style={styles.grow}>
        <Text style={styles.trackTitle} numberOfLines={largeText ? undefined : 1}>{track.title}</Text>
        <Text style={styles.muted} numberOfLines={largeText ? undefined : 1}>Sigue por donde ibas</Text>
      </View>
      <PlayButton size={40} groove={false} label={`Continuar ${track.title}`} onPress={onResume} />
    </View>
  );
}

/** While Home loads: the shape of a shelf, still (no shimmer loop), so nothing jumps when the covers arrive. */
function ShelfSkeleton({ layout }) {
  const { color } = useFolioTheme();
  const size = layout.shelfArtSize;
  return (
    <View accessible accessibilityLabel="Cargando tu inicio" accessibilityLiveRegion="polite" style={ui.skeleton}>
      <View style={[ui.skeletonTitle, { backgroundColor: color.wash }]} />
      <View style={ui.skeletonRow}>
        {[0, 1, 2].map(index => <View key={index} style={{ width: size, height: size, borderRadius: 12, backgroundColor: color.wash }} />)}
      </View>
    </View>
  );
}

/** Artists as round portraits inside a glass ring. */
function ArtistRow({ title, caption, artists, layout, nav }) {
  const { color } = useFolioTheme();
  const edge = useShelfEdge();
  const size = Math.min(104, Math.max(80, Math.floor(layout.shelfArtSize * .7)));
  if (!artists.length) return null;
  return (
    <>
      <SectionHeader title={title} caption={caption} />
      <FlatList horizontal showsHorizontalScrollIndicator={false} data={artists} keyExtractor={artist => artist.id}
        style={edge.style} contentContainerStyle={[ui.artistShelf, edge.content]} initialNumToRender={5} windowSize={3}
        renderItem={({ item }) => (
          <CoverTile centered title={item.name} detail={item.detail} size={size + 10} label={`Ver artista: ${item.name}`}
            onPress={() => nav.openCreator(item)} onLongPress={() => nav.showEntryMenu(item)} cover={(
              <View style={[ui.ring, { borderRadius: (size + 10) / 2, borderColor: color.lineStrong }]}>
                <CreatorAvatar creator={item} size={size} />
              </View>
            )} />
        )} />
    </>
  );
}

export const DiscoverScreen = React.memo(function DiscoverScreen({ library, layout, summary, nav, resume, onResume, recentTracks, savedTracks, tracksById, header, active = true }) {
  const { styles, color } = useFolioTheme();
  const edge = useShelfEdge();
  // The listener's own playlists are set a little smaller than the catalog's, so the page has a rhythm.
  const ownSize = Math.round(layout.shelfArtSize * .84);
  const now = useClock(true, 10 * 60_000);
  const hour = new Date(now).getHours();
  // On the narrowest screens the name does not fit beside the buttons.
  const name = layout.contentWidth >= 300 ? library.profile.name?.split(' ')[0] : undefined;
  const greeting = greetingFor(hour);
  const [chip, setChip] = useState(null);
  const youtube = useYouTubeHome({ summary, recentTracks, enabled: active });
  const listened = summary.topArtists.length > 0 || recentTracks.length > 0;
  // Once there is listening to go on, Home is only yours: what you play, your artists and your genres. Music for
  // everyone (trends, charts, new releases, moods) is there only until then.
  const feed = useYouTubeMusicFeed({ chip, enabled: active, general: !listened });
  const auto = useAutoPlaylists({ library, youtube, chips: feed.chips, now, enabled: active });
  const genres = useMemo(() => rankedListening(library.history).genres, [library.history]);
  const genrePicks = useMemo(() => chipsForGenres(feed.chips, genres), [feed.chips, genres]);
  const genreShelves = useGenreShelves(genrePicks, active && listened && !chip);
  // Only YouTube Music songs: what you played from other catalogs stays in Library.
  const playedOnYouTube = useMemo(() => recentTracks.filter(track => youtubeVideoId(track)).slice(0, 12), [recentTracks]);
  // Spotify's shortcuts: the albums and playlists you saved, the artists you follow and your latest songs.
  const shortcuts = useMemo(() => [
    ...library.savedAlbums.filter(item => isYouTubeCollectionId(item.id) && item.title).slice(0, 3),
    ...library.followedArtists.filter(item => isYouTubeArtistId(item.id) && item.name).slice(0, 2),
    ...playedOnYouTube,
  ].filter((entry, index, list) => list.findIndex(other => other.id === entry.id) === index),
  [library.savedAlbums, library.followedArtists, playedOnYouTube]);
  const continueTrack = resume && youtubeVideoId(resume) ? resume : null;
  // The song to go on with is not repeated among the shortcuts.
  const leadId = continueTrack?.id;
  const quickPicks = useMemo(() => shortcuts.filter(entry => entry.id !== leadId).slice(0, 6), [shortcuts, leadId]);
  const lightTrack = youtube.seed ?? youtube.forYou[0] ?? playedOnYouTube[0] ?? feed.shelves[0]?.entries.find(entry => youtubeVideoId(entry));
  const playlists = useMemo(() => homePlaylists(library.lists, library.preferences.pinned), [library.lists, library.preferences.pinned]);
  const added = useMemo(() => recentlyAdded(savedTracks, [leadId, ...quickPicks.map(entry => entry.id)]), [savedTracks, leadId, quickPicks]);
  const chipTitle = feed.chips.find(item => item.params === chip)?.title;
  // The new songs of the wave: those like what is played and, for someone who has played nothing yet, what everyone plays.
  const { forYou, because } = youtube;
  const popular = feed.shelves;
  const fresh = useMemo(() => [...forYou, ...because,
    ...genreShelves.flatMap(group => group.shelves.flatMap(shelf => shelf.entries)),
    ...(listened ? [] : popular.flatMap(shelf => shelf.entries))].filter(entry => youtubeVideoId(entry)), [forYou, because, genreShelves, listened, popular]);
  const waveCover = lightTrack ?? recentTracks[0] ?? savedTracks.at(-1);

  return (
    <>
      <HomeLight track={waveCover} />
      <View style={ui.header}>
        <View style={styles.grow}>
          <Text style={styles.kicker} numberOfLines={1}>{dateLine(now, hour)}</Text>
          <Text accessibilityRole="header" style={[styles.greeting, ui.greeting]} numberOfLines={layout.largeText ? undefined : 1}
            adjustsFontSizeToFit={!layout.largeText} minimumFontScale={.75}>
            {greeting[0]} <Text style={styles.italic}>{greeting[1]}</Text>{name ? `, ${name}` : ''}
          </Text>
        </View>
        {/* The header's round buttons share one glass container, so their glass merges instead of sampling each other. */}
        <GlassGroup style={ui.headerActions} spacing={spacing.sm}>
          {header}
          {layout.wide ? null : <GlassButton icon="settings" label="Ajustes" iconSize={20} onPress={() => nav.openSettings()} />}
        </GlassGroup>
      </View>

      <MoodChips chips={feed.chips} value={chip} onChange={setChip} />

      {chip ? <>
        {feed.loading ? <View accessibilityLiveRegion="polite" style={ui.loading}>
          <ActivityIndicator color={color.accent} />
          <Text style={styles.muted}>Buscando música para «{chipTitle}»…</Text>
        </View> : feed.failed ? <TextButton onPress={feed.retry}>No se pudo consultar el catálogo. Reintentar</TextButton> : null}
        {feed.shelves.map(shelf => <MusicShelf key={shelf.title} title={shelf.title} entries={shelf.entries} layout={layout} nav={nav} />)}
      </> : <>
        <WaveHero fresh={fresh} cover={waveCover} kind={library.preferences.wave} layout={layout} nav={nav} active={active}
          empty={!savedTracks.length && !recentTracks.length && !fresh.length && !feed.loading} />
        <ContinueRow track={continueTrack} onResume={onResume} largeText={layout.largeText} />

        <ShortcutGrid entries={quickPicks} layout={layout} nav={nav} />

        {playlists.length ? <>
          <SectionHeader title="Tus playlists" action="Ver todo" actionLabel="Ver todas tus playlists" onAction={() => nav.openLibrarySection('Playlists')} />
          <FlatList horizontal data={playlists} keyExtractor={list => list.id} showsHorizontalScrollIndicator={false}
            style={edge.style} contentContainerStyle={[ui.ownShelf, edge.content]} initialNumToRender={4} windowSize={3}
            renderItem={({ item }) => (
              <CoverTile opens titleLines={layout.largeText ? 2 : 1} tone={() => playlistTone(item, tracksById)} title={item.title} detail={`${item.ids.length} ${item.ids.length === 1 ? 'canción' : 'canciones'}`} size={ownSize}
                label={`Abrir ${item.title}`} onPress={() => nav.openPlaylist(item.id)} onLongPress={() => nav.showEntryMenu(item)}
                cover={<PlaylistCover list={item} tracksById={tracksById} size={ownSize} />} />
            )} />
        </> : null}

        <MadeForYou playlists={auto.playlists} layout={layout} nav={nav} />

        {youtube.seed ? <MusicShelf title={`Como «${splitTitle(youtube.seed.title).name}»`} caption="Parecidas a lo último que escuchaste" entries={forYou} layout={layout} nav={nav} /> : null}

        {added.length ? <>
          <SectionHeader title="Añadidas hace poco" action="Ver todo" actionLabel="Ver todas tus canciones" onAction={() => nav.openLibrarySection('Canciones')} />
          <SongList songs={added.slice(0, 4)} nav={nav} largeText={layout.largeText} />
        </> : null}

        {((feed.loading && !listened) || (youtube.loading && !forYou.length && listened)) ? <ShelfSkeleton layout={layout} />
          : feed.failed || youtube.failed ? (
            <View style={[ui.failure, { backgroundColor: color.listFill }]}>
              <Feather accessible={false} name="cloud-off" size={20} color={color.soft} />
              <Text style={[styles.muted, styles.grow, ui.failureText]}>Las sugerencias no han llegado. Lo tuyo sigue aquí.</Text>
              <TextButton onPress={() => { feed.retry(); youtube.retry(); }}>Reintentar</TextButton>
            </View>
          ) : null}

        {listened ? null : feed.shelves.map(shelf => <MusicShelf key={shelf.title} title={shelf.title} entries={shelf.entries} layout={layout} nav={nav} />)}

        {genreShelfTitles(genreShelves).map(({ key, title, caption, shelf }) => (
          <MusicShelf key={key} title={title} caption={caption} entries={shelf.entries} layout={layout} nav={nav} />
        ))}

        <ArtistRadios artists={youtube.artists.slice(0, 8)} layout={layout} nav={nav} />

        <ArtistRow title="Tus artistas" caption="Según lo que escuchas"
          artists={youtube.artists} layout={layout} nav={nav} />

        {youtube.because.length && youtube.becauseArtist ? <>
          <SectionHeader title={`Porque escuchaste ${youtube.becauseArtist.name}`} caption="Canciones parecidas a las suyas" />
          <CoverShelf entries={youtube.because} size={layout.shelfArtSize} playable
            onSelect={entry => nav.play(entry, youtube.because)} onLongPress={nav.showTrackOptions} />
        </> : null}

        {youtube.releases.length ? <>
          <SectionHeader title="Novedades de tus artistas" caption="Álbumes y sencillos recién salidos" />
          <CoverShelf entries={youtube.releases} size={Math.round(layout.shelfArtSize * .9)} onSelect={nav.openCollection} onLongPress={nav.showEntryMenu}
            detail={album => [album.artist, album.releaseYear].filter(Boolean).join(' · ')} />
        </> : null}

        {listened ? null : feed.releases.map(shelf => <MusicShelf key={'releases:' + shelf.title} title={shelf.title === 'Álbumes y singles' ? 'Nuevos lanzamientos' : shelf.title}
          caption={shelf.title === 'Álbumes y singles' ? 'Álbumes y singles recién salidos' : undefined}
          entries={shelf.entries} layout={layout} nav={nav} />)}

        {listened ? null : feed.charts.map(shelf => <MusicShelf key={'charts:' + shelf.title} title={shelf.title} caption="Listas de éxitos"
          entries={shelf.entries} layout={layout} nav={nav} />)}

        {listened ? null : <MoodGrid moods={feed.moods} layout={layout} nav={nav} />}

        <ArtistRow title="Artistas que te pueden gustar" caption="Parecidos a los que escuchas"
          artists={youtube.similar} layout={layout} nav={nav} />

        {playedOnYouTube.length ? <>
          <SectionHeader title="Vuelve a escuchar" />
          <SongList songs={playedOnYouTube.slice(0, 5)} nav={nav} largeText={layout.largeText} />
        </> : null}
      </>}
    </>
  );
});

const ui = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginBottom: spacing.lg },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  greeting: { ...type.title1 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, paddingEnd: spacing.md, marginBottom: spacing.md,
    borderRadius: corner.lg, borderCurve: 'continuous' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.md },
  skeleton: { marginTop: spacing.xl, gap: spacing.md },
  skeletonTitle: { width: '46%', height: 20, borderRadius: 6 },
  skeletonRow: { flexDirection: 'row', gap: spacing.md, overflow: 'hidden' },
  failure: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: corner.lg, borderCurve: 'continuous' },
  failureText: { marginTop: 0 },
  ownShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  artistShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  ring: { padding: 5, borderWidth: StyleSheet.hairlineWidth },
});
