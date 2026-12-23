import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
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
import { Artwork, CreatorAvatar, FullCover } from '../components/Artwork.js';
import { GlassButton, IconButton, PlayButton, SectionHeader, TextButton } from '../components/Controls.js';
import { CoverShelf, CoverTile } from '../components/CoverShelf.js';
import { ArtistRadios, MadeForYou, MoodChips, MoodGrid, MusicShelf, ShortcutGrid, SongList } from '../components/MusicShelves.js';
import { PressableScale, useClock } from '../components/motion.js';
import { GlassGroup, GlassSurface, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { OnDark } from '../theme/OnDark.js';
import { heroColor } from '../theme/styles.js';
import { corner, elevation, fonts, spacing, touch, type } from '../theme/tokens.js';

/**
 * Home, the same on iOS and Android. What it suggests comes only from YouTube Music; what it brings back is the
 * listener's own, from any source. Mood chips filter it; shortcut tiles bring back what you save and play; then your
 * radio, your playlists, the songs you added last, YouTube Music's own shelves (quick picks, trending songs, new
 * releases), radios of your artists, your artists and theirs, new albums and singles, the charts, moods and genres,
 * artists like yours and the songs you played. To look through the other catalogs (Audius, radio, bundled recordings,
 * your files) there are Search and Library.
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

function creditLine(songs) {
  const names = [];
  for (const song of songs) {
    const name = String(song.artist ?? '').split(/\s*(?:&|,|\bfeat\.?|\bft\.?)\s*/i)[0];
    if (name && !names.includes(name)) names.push(name);
    if (names.length === 3) break;
  }
  return names.join(', ') + (songs.length > names.length ? ' y más' : '');
}

/**
 * "Radio para ti", as the identity's mix card: the seed's cover fills a tall card, a mono tag names it, and a glass
 * panel at its foot holds the title in serif italic, who plays in it, and the cream play disc. The card is dark in
 * every theme, so it draws its controls as on dark.
 */
function RadioHero({ seed, leads = false, songs, layout, nav }) {
  const { highContrast } = useFolioTheme();
  const native = useNativeGlass();
  const compact = layout.contentWidth < 340;
  // The song of the lead, just above, is not shown again: the card then takes the cover of the first song it plays.
  const title = !seed ? 'Para ti' : leads ? `Como ${seed.title}` : seed.title;
  const cover = leads || !seed ? songs[0] : seed;
  const panel = (
    <>
      <View style={ui.mixCopy}>
        <Text accessibilityRole="header" accessibilityLabel={seed ? `Radio basada en ${seed.title}` : 'Radio para ti'}
          style={ui.mixTitle} numberOfLines={layout.largeText ? undefined : 2}>{title}</Text>
        <Text style={ui.mixDetail} numberOfLines={layout.largeText ? undefined : 1}>{creditLine(songs)}</Text>
      </View>
      <PlayButton size={compact ? 46 : 52} groove={false} label={`Reproducir la radio. Empieza con ${songs[0].title}`}
        onPress={() => nav.play(songs[0], songs)} />
    </>
  );
  return (
    <OnDark>
      <View style={[ui.mixCard, { minHeight: compact ? 230 : Math.min(300, Math.round(layout.contentWidth * .74)) }]}>
        {highContrast ? null : <FullCover track={cover} />}
        <LinearGradient pointerEvents="none" colors={highContrast ? heroColor.strongGradient : ['#061B1B33', '#061B1B00', '#061B1BB8']}
          locations={highContrast ? undefined : [0, .4, 1]} style={StyleSheet.absoluteFill} />
        <View style={ui.mixTop}>
          {/* The card is dark in every theme, so its tag uses its own colours rather than glass. */}
          <View style={[ui.tag, ui.onHero]}>
            <View style={ui.tagDot} />
            <Text style={ui.tagText}>Radio para ti</Text>
          </View>
          {native ? (
            <GlassButton icon="shuffle" variant="clear" iconSize={20} tint={heroColor.text} label="Reproducir la radio en orden aleatorio"
              onPress={() => nav.shufflePlay(songs)} />
          ) : (
            <View style={[ui.glassCircle, ui.onHero]}>
              <IconButton icon="shuffle" label="Reproducir la radio en orden aleatorio" tint={heroColor.text} iconSize={20} onPress={() => nav.shufflePlay(songs)} />
            </View>
          )}
        </View>
        {native ? <GlassSurface radius={24} variant="clear" style={[ui.mixPanel, ui.mixPanelRow]}>{panel}</GlassSurface>
          : <View style={[ui.mixPanel, ui.mixPanelRow, ui.mixPanelFallback]}>{panel}</View>}
      </View>
    </OnDark>
  );
}

/**
 * The lead of Home: the song that plays, or the one to continue, set large over the light of its own cover. It is
 * editorial rather than a card: the cover, the title in the display face and the play disc, with the way into
 * Now Playing. Tapping the cover or the title opens the player; the disc plays or pauses without leaving Home.
 */
function ListeningLead({ track, playing, live, onToggle, onOpen, layout }) {
  const { styles, color } = useFolioTheme();
  const stacked = layout.largeText || layout.contentWidth < 300;
  const size = stacked ? Math.min(layout.contentWidth, 220) : Math.min(128, Math.round(layout.contentWidth * .36));
  const label = live ? (playing ? 'Sonando ahora' : 'En pausa') : 'Continuar escuchando';
  return (
    <View style={[ui.lead, stacked && ui.leadStacked]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={live ? 'Abrir En reproducción: ' + track.title : 'Continuar ' + track.title}
        onPress={live ? onOpen : onToggle}>
        <View style={elevation(1, color)}><Artwork track={track} size={size} /></View>
      </PressableScale>
      <View style={[ui.leadCopy, stacked && ui.leadCopyStacked]}>
        <Text style={[styles.kicker, live && playing && { color: color.accent }]}>{label}</Text>
        <Text accessibilityRole="header" style={[ui.leadTitle, { color: color.ink }]} numberOfLines={layout.largeText ? undefined : 2}
          onPress={live ? onOpen : undefined}>{track.title}</Text>
        <Text style={styles.muted} numberOfLines={layout.largeText ? undefined : 1}>{track.artist}</Text>
        <View style={ui.leadActions}>
          <PlayButton size={44} icon={live && playing ? 'pause' : 'play'} onPress={onToggle}
            label={live && playing ? 'Pausar ' + track.title : (live ? 'Reanudar ' : 'Continuar ') + track.title} />
          {live ? <TextButton onPress={onOpen} label="Abrir En reproducción">Abrir</TextButton> : null}
        </View>
      </View>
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

/** Until YouTube Music has recommendations for you, the way into YouTube Music search. */
function SearchInvite({ nav }) {
  const { styles, color } = useFolioTheme();
  // A glass card: native glass never sits under a scaling parent.
  const native = useNativeGlass();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel="Buscar música" onPress={() => nav.selectTab('search')}
      scaleTo={native ? 1 : undefined}>
      <GlassSurface radius={22} style={ui.invite}>
        <View style={[ui.inviteIcon, { backgroundColor: color.ink }]}>
          <Feather accessible={false} name="search" size={20} color={color.paper} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.trackTitle}>Busca tu música</Text>
          <Text style={styles.muted}>Escucha canciones y artistas, y tu inicio se llenará de recomendaciones.</Text>
        </View>
        <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
      </GlassSurface>
    </PressableScale>
  );
}

export const DiscoverScreen = React.memo(function DiscoverScreen({ library, layout, summary, nav, resume, onResume, recentTracks, savedTracks, tracksById, header, nowPlaying, active = true }) {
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
  // The song in the lead is not repeated among the shortcuts.
  const leadId = nowPlaying?.track.id ?? continueTrack?.id;
  const quickPicks = useMemo(() => shortcuts.filter(entry => entry.id !== leadId).slice(0, 6), [shortcuts, leadId]);
  const lightTrack = youtube.seed ?? youtube.forYou[0] ?? playedOnYouTube[0] ?? feed.shelves[0]?.entries.find(entry => youtubeVideoId(entry));
  const playlists = useMemo(() => homePlaylists(library.lists, library.preferences.pinned), [library.lists, library.preferences.pinned]);
  const added = useMemo(() => recentlyAdded(savedTracks, [leadId, ...quickPicks.map(entry => entry.id)]), [savedTracks, leadId, quickPicks]);
  const chipTitle = feed.chips.find(item => item.params === chip)?.title;

  return (
    <>
      <AmbientLight track={lightTrack} />
      <View style={ui.header}>
        <View style={styles.grow}>
          <Text style={styles.kicker} numberOfLines={1}>{dateLine(now, hour)}</Text>
          <Text accessibilityRole="header" style={styles.greeting} numberOfLines={layout.largeText ? undefined : 2}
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
        {nowPlaying ? <ListeningLead track={nowPlaying.track} playing={nowPlaying.playing} live onToggle={nowPlaying.onToggle}
          onOpen={nowPlaying.onOpen} layout={layout} />
          : continueTrack ? <ListeningLead track={continueTrack} onToggle={onResume} layout={layout} /> : null}

        <ShortcutGrid entries={quickPicks} layout={layout} nav={nav} />

        {youtube.forYou.length ? <View style={[ui.hero, quickPicks.length >= 2 && ui.heroSpaced]}>
          <RadioHero seed={youtube.seed} leads={Boolean(leadId) && youtube.seed?.id === leadId} songs={youtube.forYou} layout={layout} nav={nav} />
        </View> : !nowPlaying && !continueTrack && !listened ? <SearchInvite nav={nav} /> : null}

        {((feed.loading && !listened) || (youtube.loading && !youtube.forYou.length && listened)) ? <ShelfSkeleton layout={layout} />
          : feed.failed || youtube.failed ? (
            <View style={ui.failure}>
              <Text style={styles.muted}>El catálogo no respondió. Tu biblioteca y lo que suena siguen disponibles.</Text>
              <TextButton onPress={() => { feed.retry(); youtube.retry(); }}>Reintentar</TextButton>
            </View>
          ) : null}

        <MadeForYou playlists={auto.playlists} layout={layout} nav={nav} />

        {playlists.length ? <>
          <SectionHeader title="Tus playlists" action="Ver todo" actionLabel="Ver todas tus playlists" onAction={() => nav.openLibrarySection('Playlists')} />
          <FlatList horizontal data={playlists} keyExtractor={list => list.id} showsHorizontalScrollIndicator={false}
            style={edge.style} contentContainerStyle={[ui.ownShelf, edge.content]} initialNumToRender={4} windowSize={3}
            renderItem={({ item }) => (
              <CoverTile opens tone={() => playlistTone(item, tracksById)} title={item.title} detail={`${item.ids.length} ${item.ids.length === 1 ? 'canción' : 'canciones'}`} size={ownSize}
                label={`Abrir ${item.title}`} onPress={() => nav.openPlaylist(item.id)} onLongPress={() => nav.showEntryMenu(item)}
                cover={<PlaylistCover list={item} tracksById={tracksById} size={ownSize} />} />
            )} />
        </> : null}

        {added.length ? <>
          <SectionHeader title="Añadidas hace poco" action="Ver todo" actionLabel="Ver todas tus canciones" onAction={() => nav.openLibrarySection('Canciones')} />
          <SongList songs={added.slice(0, 4)} nav={nav} currentId={nowPlaying?.track.id} playing={nowPlaying?.playing} largeText={layout.largeText} />
        </> : null}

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
          <SongList songs={playedOnYouTube.slice(0, 5)} nav={nav} currentId={nowPlaying?.track.id} playing={nowPlaying?.playing}
            largeText={layout.largeText} />
        </> : null}
      </>}
    </>
  );
});

const ui = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginBottom: spacing.lg },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  glassCircle: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  // Dark enough for cream type over the lightest cover.
  onHero: { backgroundColor: 'rgba(6, 27, 27, .58)', borderWidth: StyleSheet.hairlineWidth, borderColor: heroColor.scrimEdge },
  hero: { marginBottom: spacing.lg },
  heroSpaced: { marginTop: spacing.lg },
  mixCard: { justifyContent: 'space-between', padding: spacing.md, borderRadius: corner.xxl, borderCurve: 'continuous',
    overflow: 'hidden', backgroundColor: heroColor.background },
  mixTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, padding: spacing.xxs },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: corner.round },
  tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: heroColor.accent },
  tagText: { ...type.kicker, color: heroColor.text },
  mixPanel: { marginTop: spacing.lg },
  mixPanelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingStart: spacing.lg,
    paddingEnd: spacing.sm },
  mixPanelFallback: { borderRadius: 24, borderCurve: 'continuous', backgroundColor: 'rgba(8, 34, 34, .5)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: heroColor.scrimEdge },
  mixTitle: { fontFamily: fonts.displayItalic, fontSize: 30, lineHeight: 34, fontWeight: 'normal', color: heroColor.text },
  mixCopy: { flex: 1, minWidth: 0, gap: 2 },
  mixDetail: { ...type.footnote, color: heroColor.detail },
  lead: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.xl },
  leadStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  leadCopy: { flex: 1, minWidth: 0, gap: 2 },
  leadCopyStacked: { alignSelf: 'stretch' },
  leadTitle: { ...type.title1, fontSize: 30, lineHeight: 34, marginTop: 2 },
  leadActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.md },
  skeleton: { marginTop: spacing.xl, gap: spacing.md },
  skeletonTitle: { width: '46%', height: 20, borderRadius: 6 },
  skeletonRow: { flexDirection: 'row', gap: spacing.md, overflow: 'hidden' },
  failure: { gap: spacing.xs, marginVertical: spacing.md },
  ownShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  artistShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  ring: { padding: 5, borderWidth: StyleSheet.hairlineWidth },
  invite: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, marginBottom: spacing.lg },
  inviteIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
