import React, { use, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { splitTitle } from '../catalog/cleanTitle.js';
import { isYouTubeArtistId, isYouTubeCollectionId } from '../library/listeningLibrary.js';
import { useYouTubeHome } from '../library/useYouTubeHome.js';
import { useGenreShelves, useYouTubeMusicFeed } from '../library/useYouTubeMusicFeed.js';
import { chipsForGenres } from '../library/genreChips.js';
import { rankedListening } from '../library/listeningStats.js';
import { useAutoPlaylists } from '../library/useAutoPlaylists.js';
import { genreShelfTitles, homePlaylists, oncePerSong, recentlyAdded } from '../library/homeShelves.js';
import { PlaylistCover, playlistTone } from '../library/PlaylistCover.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { AmbientLight } from '../components/AmbientLight.js';
import { Artwork, CreatorAvatar } from '../components/Artwork.js';
import { ButtonCapsule, IconButton, PlayButton, SectionHeader, TextButton } from '../components/Controls.js';
import { Columns, columnsFor } from '../components/Columns.js';
import { CoverShelf, CoverTile } from '../components/CoverShelf.js';
import { DiscoverTile } from '../components/DiscoverTile.js';
import { GenreTiles, genreColumns } from '../components/GenreTiles.js';
import { ArtistRadios, MadeForYou, MoodChips, MoodGrid, MusicShelf, ShortcutGrid, SongList, isSongEntry } from '../components/MusicShelves.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { WaveHero } from '../components/WaveHero.js';
import { useClock } from '../components/motion.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { useFolioTheme } from '../theme/appearance.js';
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

// With fewer new songs than these, Descubrir is not worth opening.
const worthOpening = 6;

const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' });

/** The mono line over the greeting: "mié 9 dic · tarde" (set in capitals by the kicker style). */
function dateLine(now, hour) {
  const part = hour >= 5 && hour < 13 ? 'mañana' : hour >= 13 && hour < 21 ? 'tarde' : 'noche';
  const date = dayFormat.format(new Date(now)).replace(/[.,]/g, '').replace(/\s+/g, ' ');
  return `${date} · ${part}`;
}

/** The cover of what plays lights the page, or that of the last song when nothing does. */
function HomeLight({ track, layout }) {
  return <AmbientLight track={use(NowPlaying)?.track ?? track} layout={layout} />;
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

/**
 * The greeting under the day, and in a capsule of glass, as at the head of Biblioteca and Perfil, day or night and Ajustes. Where there is a sidebar those two are in it. With very large text the greeting goes under them.
 */
function HomeHeader({ date, greeting, name, layout, editable, nav }) {
  const { styles, color } = useFolioTheme();
  const words = (
    <Text accessibilityRole="header" style={[styles.greeting, ui.greeting]} numberOfLines={layout.largeText ? undefined : 1}
      adjustsFontSizeToFit={!layout.largeText} minimumFontScale={.7}>
      {greeting[0]} <Text style={styles.italic}>{greeting[1]}</Text>{name ? `, ${name}` : ''}
    </Text>
  );
  return (
    <View style={ui.header}>
      <View style={ui.headerRow}>
        <View style={styles.grow}>
          <Text style={styles.kicker} numberOfLines={1}>{date}</Text>
          {layout.largeText ? null : words}
        </View>
        {layout.wide ? null : <ButtonCapsule>
          <ThemeToggle onChange={nav.changeTheme} disabled={!editable} />
          <IconButton label="Ajustes" onPress={() => nav.openSettings()}><Ionicons accessible={false} name="options-outline" size={22} color={color.ink} /></IconButton>
        </ButtonCapsule>}
      </View>
      {layout.largeText ? words : null}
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
        {Array.from({ length: layout.desk ? layout.shelfCount : 3 }, (_, index) => <View key={index} style={{ width: size, height: size, borderRadius: 12, backgroundColor: color.wash }} />)}
      </View>
    </View>
  );
}

/** Artists as round portraits inside a glass ring. */
function ArtistRow({ title, caption, artists, layout, nav }) {
  const { color } = useFolioTheme();
  const edge = useShelfEdge();
  const size = Math.min(layout.desk ? 140 : 104, Math.max(80, Math.floor(layout.shelfArtSize * .7)));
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

export const DiscoverScreen = React.memo(function DiscoverScreen({ library, layout, summary, nav, resume, onResume, recentTracks, savedTracks, tracksById, editable, active = true }) {
  const { styles, color } = useFolioTheme();
  const edge = useShelfEdge();
  // The listener's own playlists are set a little smaller than the catalog's, so the page has a rhythm.
  const ownSize = layout.desk ? layout.shelfArtSize : Math.round(layout.shelfArtSize * .84);
  const now = useClock(true, 10 * 60_000);
  const hour = new Date(now).getHours();
  const name = library.profile.name?.split(' ')[0];
  const greeting = greetingFor(hour);
  const [chip, setChip] = useState(null);
  const youtube = useYouTubeHome({ summary, library, recentTracks, enabled: active });
  const listened = summary.topArtists.length > 0 || recentTracks.length > 0;
  // Once there is listening to go on, or the artists picked in the welcome, Home is only yours: what you play, your artists
  // and your genres. Music for everyone (trends, charts, new releases, moods) is there only until then.
  const known = listened || youtube.seeded;
  const feed = useYouTubeMusicFeed({ chip, enabled: active, general: !known });
  const auto = useAutoPlaylists({ library, youtube, chips: feed.chips, now, enabled: active });
  const genres = useMemo(() => rankedListening(library.history).genres, [library.history]);
  const genrePicks = useMemo(() => chipsForGenres(feed.chips, genres), [feed.chips, genres]);
  const genreShelves = useGenreShelves(genrePicks, active && listened && !chip);
  // Only YouTube Music songs: what you played from other catalogs stays in Library.
  const playedOnYouTube = useMemo(() => oncePerSong(recentTracks.filter(track => youtubeVideoId(track))).slice(0, 12), [recentTracks]);
  // Spotify's shortcuts: the albums and playlists you saved, the artists you follow and your latest songs.
  // The song to go on with is not repeated among them.
  const continueTrack = resume && youtubeVideoId(resume) ? resume : null;
  const leadId = continueTrack?.id;
  const shortcuts = useMemo(() => [
    ...library.savedAlbums.filter(item => isYouTubeCollectionId(item.id) && item.title).slice(0, 3),
    ...library.followedArtists.filter(item => isYouTubeArtistId(item.id) && item.name).slice(0, 2),
    ...oncePerSong(playedOnYouTube, continueTrack),
  ].filter((entry, index, list) => list.findIndex(other => other.id === entry.id) === index),
  [library.savedAlbums, library.followedArtists, playedOnYouTube, continueTrack]);
  const quickPicks = useMemo(() => shortcuts.filter(entry => entry.id !== leadId).slice(0, layout.desk ? 12 : 6), [shortcuts, leadId, layout.desk]);
  // On a computer there is room for so many of them that few of the last songs are left for the foot of the page: only those are there.
  const again = useMemo(() => {
    if (!layout.desk) return playedOnYouTube;
    const seen = new Set([leadId, ...quickPicks.map(entry => entry.id)]);
    const left = playedOnYouTube.filter(entry => !seen.has(entry.id));
    return left.length > 2 ? left : [];
  }, [layout.desk, leadId, playedOnYouTube, quickPicks]);
  const lightTrack = youtube.seed ?? youtube.forYou[0] ?? playedOnYouTube[0] ?? feed.shelves[0]?.entries.find(entry => youtubeVideoId(entry));
  const playlists = useMemo(() => homePlaylists(library.lists, library.preferences.pinned), [library.lists, library.preferences.pinned]);
  const added = useMemo(() => recentlyAdded(savedTracks, [leadId, ...quickPicks.map(entry => entry.id)]), [savedTracks, leadId, quickPicks]);
  const chipTitle = feed.chips.find(item => item.params === chip)?.title;
  // The new songs of the wave: those like what is played and, for someone who has played nothing yet, what everyone plays.
  const { forYou, because } = youtube;
  const popular = feed.shelves;
  const fresh = useMemo(() => [...forYou, ...because,
    ...genreShelves.flatMap(group => group.shelves.flatMap(shelf => shelf.entries)),
    ...(known && !feed.reserve ? [] : popular.flatMap(shelf => shelf.entries))].filter(isSongEntry), [feed.reserve, forYou, because, genreShelves, known, popular]);
  const waveCover = lightTrack ?? recentTracks[0] ?? savedTracks.at(-1);
  // In sight are some of the ones that are not in the first shelves.
  const toDiscover = useMemo(() => (fresh.length < worthOpening ? [] : fresh.slice(Math.floor(fresh.length / 2))), [fresh]);
  // In the window of a computer "Tu onda" shares its row with the shortcuts or, for someone new, with what there is to explore.
  const { moods } = feed;
  const explores = quickPicks.length < 2 && moods.length > 0;
  const beside = layout.desk && !layout.largeText && layout.contentWidth >= 600 && (quickPicks.length > 1 || explores);
  const heroWidth = Math.round(Math.min(480, layout.contentWidth * .46));
  const heroLayout = useMemo(() => (beside ? { ...layout, contentWidth: heroWidth } : layout), [beside, heroWidth, layout]);
  const sideLayout = useMemo(() => (beside ? { ...layout, contentWidth: layout.contentWidth - heroWidth - spacing.xl } : layout), [beside, heroWidth, layout]);
  const inRow = columnsFor(layout);

  return (
    <>
      <HomeLight track={waveCover} layout={layout} />
      <HomeHeader date={dateLine(now, hour)} greeting={greeting} name={name} layout={layout} editable={editable} nav={nav} />

      <MoodChips chips={feed.chips} value={chip} onChange={setChip} />

      {chip ? <>
        {feed.loading ? <View accessibilityLiveRegion="polite" style={ui.loading}>
          <ActivityIndicator color={color.accent} />
          <Text style={styles.muted}>Buscando música para «{chipTitle}»…</Text>
        </View> : feed.failed ? <TextButton onPress={feed.retry}>No se pudo consultar el catálogo. Reintentar</TextButton> : null}
        {feed.shelves.map(shelf => <MusicShelf key={shelf.title} title={shelf.title} entries={shelf.entries} layout={layout} nav={nav} />)}
      </> : <>
        <View style={beside && ui.lead}>
          <View style={beside && { width: heroWidth }}>
            <WaveHero fresh={fresh} cover={waveCover} kind={library.preferences.wave} layout={heroLayout} nav={nav} active={active}
              empty={!savedTracks.length && !recentTracks.length && !fresh.length && !feed.loading && !youtube.loading} />
            <ContinueRow track={continueTrack} onResume={onResume} largeText={layout.largeText} />
            {toDiscover.length || youtube.loading || feed.loading ? <DiscoverTile songs={toDiscover} onOpen={() => nav.openDiscover(fresh)} largeText={layout.largeText} /> : null}
          </View>
          <View style={beside && styles.grow}>
            {beside && explores ? <GenreTiles items={moods.slice(0, genreColumns(sideLayout) * 3).map(mood => ({ id: mood.browseId + mood.params, title: mood.title }))}
              layout={sideLayout} onOpen={at => nav.openShelves({ ...moods[at], look: at })} /> : <ShortcutGrid entries={quickPicks} layout={sideLayout} nav={nav} />}
          </View>
        </View>

        {/* In the window of a computer they are always in sight, along its side. */}
        {playlists.length && !layout.onTable ? <>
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

        {youtube.seed ? <MusicShelf title={`Como «${splitTitle(youtube.seed.title).name}»`} caption="Parecidas a lo último que escuchaste" entries={forYou} layout={layout} nav={nav} />
          : <MusicShelf title="Para empezar" caption="De los artistas que te gustan" entries={forYou} layout={layout} nav={nav} />}

        {added.length ? <>
          <SectionHeader title="Añadidas hace poco" action="Ver todo" actionLabel="Ver todas tus canciones" onAction={() => nav.openLibrarySection('Canciones')} />
          <Columns layout={layout}><SongList songs={added.slice(0, inRow > 1 ? inRow * 3 : 4)} nav={nav} largeText={layout.largeText} /></Columns>
        </> : null}

        {((feed.loading && !known) || (youtube.loading && !forYou.length && known)) ? <ShelfSkeleton layout={layout} />
          : feed.failed || (youtube.failed && !feed.reserve) ? (
            <View style={[ui.failure, { backgroundColor: color.listFill }]}>
              <Feather accessible={false} name="cloud-off" size={20} color={color.soft} />
              <Text style={[styles.muted, styles.grow, ui.failureText]}>Las sugerencias no han llegado. Lo tuyo sigue aquí.</Text>
              <TextButton onPress={() => { feed.retry(); youtube.retry(); }}>Reintentar</TextButton>
            </View>
          ) : null}

        {known && !feed.reserve ? null : feed.shelves.map(shelf => <MusicShelf key={shelf.title} title={shelf.title} entries={shelf.entries} layout={layout} nav={nav} />)}

        {genreShelfTitles(genreShelves).map(({ key, title, caption, shelf }) => (
          <MusicShelf key={key} title={title} caption={caption} entries={shelf.entries} layout={layout} nav={nav} />
        ))}

        <ArtistRow title="Tus artistas" caption={listened ? 'Según lo que escuchas' : 'Los que has elegido'}
          artists={youtube.artists} layout={layout} nav={nav} />

        {youtube.because.length && youtube.becauseArtist ? <>
          <SectionHeader title={`${youtube.becausePlayed ? 'Porque escuchaste' : 'Porque te gusta'} ${youtube.becauseArtist.name}`} caption="Canciones parecidas a las suyas" />
          <CoverShelf entries={youtube.because} size={layout.shelfArtSize} playable
            onSelect={entry => nav.play(entry, youtube.because)} onLongPress={nav.showTrackOptions} />
        </> : null}

        {/* Not beside the shelf of the same artists. */}
        <ArtistRadios artists={youtube.artists.slice(0, 8)} layout={layout} nav={nav} />

        {youtube.releases.length ? <>
          <SectionHeader title="Novedades de tus artistas" caption="Álbumes y sencillos recién salidos" />
          <CoverShelf entries={youtube.releases} size={layout.desk ? layout.shelfArtSize : Math.round(layout.shelfArtSize * .9)} onSelect={nav.openCollection} onLongPress={nav.showEntryMenu}
            detail={album => [album.artist, album.releaseYear].filter(Boolean).join(' · ')} />
        </> : null}

        {known ? null : feed.releases.map(shelf => <MusicShelf key={'releases:' + shelf.title} title={shelf.title === 'Álbumes y singles' ? 'Nuevos lanzamientos' : shelf.title}
          caption={shelf.title === 'Álbumes y singles' ? 'Álbumes y singles recién salidos' : undefined}
          entries={shelf.entries} layout={layout} nav={nav} />)}

        {known ? null : feed.charts.map(shelf => <MusicShelf key={'charts:' + shelf.title} title={shelf.title} caption="Listas de éxitos"
          entries={shelf.entries} layout={layout} nav={nav} />)}

        {known || (beside && explores) ? null : <MoodGrid moods={moods} layout={layout} nav={nav} />}

        <ArtistRow title="Artistas que te pueden gustar" caption={listened ? 'Parecidos a los que escuchas' : 'Parecidos a los que has elegido'}
          artists={youtube.similar} layout={layout} nav={nav} />

        {again.length ? <>
          <SectionHeader title="Vuelve a escuchar" />
          <Columns layout={layout}><SongList songs={again.slice(0, inRow > 1 ? inRow * 3 : 5)} nav={nav} largeText={layout.largeText} /></Columns>
        </> : null}
      </>}
    </>
  );
});

const ui = StyleSheet.create({
  header: { marginBottom: spacing.lg, gap: spacing.sm },
  lead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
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
