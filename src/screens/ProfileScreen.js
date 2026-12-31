import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { AmbientLight } from '../components/AmbientLight.js';
import { ArtistWall } from '../components/ArtistWall.js';
import { Artwork, artworkTone, CreatorAvatar } from '../components/Artwork.js';
import { ActionButton, ButtonCapsule, EmptyState, IconButton, RoundAction, SectionHeader, TextTabs } from '../components/Controls.js';
import { Columns, columnsFor, InColumns } from '../components/Columns.js';
import { CoverTile } from '../components/CoverShelf.js';
import { FitText } from '../components/FitText.js';
import { ListeningHalo } from '../components/ListeningHalo.js';
import { PressableScale, useClock } from '../components/motion.js';
import { dayTitle } from '../library/historyDays.js';
import { isPrivateSession } from '../library/listeningLibrary.js';
import { rankedListening, recapTotals } from '../library/listeningStats.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { useListenedAlbums } from '../library/useListenedAlbums.js';
import { useTopArtists } from '../library/useTopArtists.js';
import { ListeningRecap } from './ListeningRecap.js';
import { fitting } from './recapFigures.js';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { corner, fonts, spacing, type } from '../theme/tokens.js';

const numberFormat = new Intl.NumberFormat('es');
// How many artists there are, how many of the most listened songs show at first, and how many of these there are at most.
const artistsRanked = 10;
const songsShown = 5;
const songsRanked = 25;
const genresShown = 5;
// Beside each other, the songs and the albums are as tall as one another.
const songsBeside = 6;
const smallCover = 44;
// From this width on the head of the page is in three parts, and the recap a cover of its own, and not a button.
const roomForThree = 800;
// What is written over a cover.
const shade = ['rgba(4, 14, 14, 0)', 'rgba(4, 14, 14, .3)', 'rgba(4, 14, 14, .84)'];

function minutesLabel(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 600) return `${numberFormat.format(Math.round(minutes / 60))} h`;
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${numberFormat.format(minutes)} min`;
}

/** Time listened, or the number of plays while it is still under a minute ("0 min" says nothing). */
function listenLabel({ seconds, plays }) {
  return seconds >= 60 || !plays ? minutesLabel(seconds) : `${plays} ${plays === 1 ? 'reproducción' : 'reproducciones'}`;
}

/** The three parts of the head of a wide page: the halo in the middle, as on a phone, with two sides of the same width, and the cover of the recap at the end of one. */
function threeParts(width) {
  const halo = Math.round(Math.max(312, Math.min(400, width * .3)));
  const gap = Math.round(Math.max(28, Math.min(64, width * .04)));
  const side = Math.floor((width - halo) / 2 - gap);
  return { halo, gap, side, cover: Math.min(side, Math.round(halo * .9)) };
}

/**
 * The name of the listener, as large as it fits, and three figures of all they have heard. In the middle of the page, at the side of
 * the halo (`listed`) with the figures one under another, or there on a phone on its side (`beside`), which has no height for that.
 */
function Who({ name, figures, beside, listed, width, children }) {
  const { styles, color } = useFolioTheme();
  // In one line, if it is large in one.
  const inOne = listed ? fitting(name, { width, most: 88, least: 1, lines: 1 }) : 0;
  const size = inOne >= 44 ? inOne : fitting(name, { width, most: listed ? 60 : beside ? 76 : 46, least: 30, lines: 2 });
  if (listed) return (
    <View style={[ui.who, { width }]}>
      <Text accessibilityRole="header" numberOfLines={2} style={[ui.name, { color: color.ink, fontSize: size, lineHeight: Math.round(size * 1.06), letterSpacing: -size * .016 }]}>{name}</Text>
      {figures ? <View style={ui.list}>
        {figures.map(([value, label], index) => (
          <View key={label} accessible accessibilityLabel={`${value} ${label}`} style={[ui.listed, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.lineStrong }]}>
            <Text style={[ui.figureValue, { color: color.ink }]} numberOfLines={1}>{value}</Text>
            <Text style={[styles.muted, ui.figureLabel]} numberOfLines={1}>{label}</Text>
          </View>
        ))}
      </View> : null}
      {children}
    </View>
  );
  return (
    <View style={[ui.who, beside ? styles.grow : ui.whoCentred]}>
      <FitText accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.6} maxFontSizeMultiplier={1.4}
        style={[ui.name, !beside && ui.centredText, { color: color.ink, fontSize: size, lineHeight: Math.round(size * 1.06), letterSpacing: -size * .016 }]}>{name}</FitText>
      {figures ? <View style={[ui.figures, beside && ui.figuresBeside]}>
        {figures.map(([value, label], index) => (
          <View key={label} accessible accessibilityLabel={`${value} ${label}`} style={[ui.figure, beside ? ui.figureBeside : ui.centred, index > 0 && { borderStartWidth: StyleSheet.hairlineWidth, borderStartColor: color.lineStrong }, beside && index > 0 && ui.figureAfter]}>
            <Text style={[ui.figureValue, beside && ui.figureLarge, { color: color.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}>{value}</Text>
            <Text style={[styles.muted, ui.figureLabel]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} maxFontSizeMultiplier={1.2}>{label}</Text>
          </View>
        ))}
      </View> : null}
      {children}
    </View>
  );
}

/** The way to the recap where the page is wide: the cover of the song they play most, with the year on it. */
function RecapCover({ track, year, size, onPress }) {
  const tall = Math.round(size * .24);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Tu resumen de ${year}`} onPress={onPress} style={{ width: size, height: size }}>
      <Artwork track={track} size={size} radius={corner.xl} highResolution />
      <LinearGradient pointerEvents="none" colors={shade} locations={[.2, .52, 1]} style={[StyleSheet.absoluteFill, ui.recapShade]} />
      <View pointerEvents="none" style={ui.recapWords}>
        <View>
          <Text style={ui.recapKicker}>Tu resumen</Text>
          <Text style={[ui.recapYear, { fontSize: tall, lineHeight: tall + 2 }]}>{year}</Text>
        </View>
        <Feather accessible={false} name="arrow-up-right" size={24} color={heroColor.text} />
      </View>
    </PressableScale>
  );
}

/** The albums heard most, as covers that open their page; one that no catalog has is looked for with its name. */
function AlbumCovers({ albums, width, columns, rows, tracksById, nav }) {
  const size = Math.floor((width - spacing.md * (columns - 1)) / columns);
  const shown = useMemo(() => albums.slice(0, columns * rows), [albums, columns, rows]);
  const pages = useListenedAlbums(shown, tracksById);
  return (
    <View style={ui.covers}>
      {shown.map((album, index) => {
        const song = tracksById.get(album.track.id) ?? album.track;
        const page = pages[index];
        const open = !page ? () => nav.searchFor(`${album.name} ${album.detail}`) : page.kind === 'mb-album' ? () => nav.openMusicBrainz(page) : () => nav.openCollection(page);
        return <CoverTile key={album.key} opens={Boolean(page)} tone={() => artworkTone(song)} title={album.name} detail={`${listenLabel(album)} · ${album.detail}`} titleLines={1} size={size}
          label={`Número ${index + 1}: ${album.name}, de ${album.detail}, ${listenLabel(album)}`} onPress={open} onLongPress={page ? () => nav.showEntryMenu(page) : undefined} cover={<Artwork track={song} size={size} />} />;
      })}
    </View>
  );
}

/** The genres heard most, each one with a line as long as its time against the first. */
function GenreLines({ genres, layout }) {
  const { styles, color } = useFolioTheme();
  const most = Math.max(1, genres[0].seconds);
  return (
    <Columns layout={layout} most={2}>
      {genres.slice(0, genresShown).map((genre, index) => (
        <View key={genre.key} accessible accessibilityLabel={`Número ${index + 1}: ${genre.name}, ${listenLabel(genre)}`} style={ui.genre}>
          <View style={ui.genreWords}>
            <Text style={[styles.trackTitle, styles.grow]} numberOfLines={1}>{genre.name}</Text>
            <Text style={[styles.muted, ui.genreTime]}>{listenLabel(genre)}</Text>
          </View>
          <View style={[ui.groove, { backgroundColor: color.line }]}>
            <View style={[ui.fill, { width: `${Math.max(2, Math.min(100, genre.seconds / most * 100))}%`, backgroundColor: color.accent, opacity: 1 - index * .13 }]} />
          </View>
        </View>
      ))}
    </Columns>
  );
}

/** What the listener keeps, in four doors with how much there is behind each one. Where the library is along the page they are there. */
function Doors({ doors, layout }) {
  const { styles, color } = useFolioTheme();
  // On the narrowest phones a word goes before a picture.
  const narrow = layout.contentWidth < 320 && !layout.largeText;
  return (
    <View style={ui.doors}>
      {doors.map(({ id, title, detail, cover, onPress }) => (
        <PressableScale key={id} accessibilityRole="button" accessibilityLabel={`${title}, ${detail}`} onPress={onPress}
          style={[ui.door, { backgroundColor: color.wash }, layout.largeText && ui.wholeRow]}>
          <View style={styles.grow}>
            <Text style={styles.trackTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.muted} numberOfLines={1}>{detail}</Text>
          </View>
          {narrow ? null : cover}
        </PressableScale>
      ))}
    </View>
  );
}

/** The way to the history, with the last covers heard: in the window of a computer, where the rest of the library is along the page. */
function HistoryDoor({ tracks, detail, width, onPress }) {
  const { styles, color } = useFolioTheme();
  const covers = Math.max(3, Math.min(10, Math.floor((width - 320) / (smallCover + spacing.sm))));
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Historial. ${detail}`} onPress={onPress} scaleTo={.99} style={[ui.door, ui.history, { backgroundColor: color.wash }]}>
      <View style={styles.grow}>
        <Text style={styles.trackTitle}>Historial</Text>
        <Text style={styles.muted} numberOfLines={1}>{detail}</Text>
      </View>
      <View style={ui.lastCovers}>{tracks.slice(0, covers).map(track => <Artwork key={track.id} track={track} size={smallCover} />)}</View>
      <Feather accessible={false} name="chevron-right" size={18} color={color.faint} />
    </PressableScale>
  );
}

/** What is heard most: songs, albums and genres, side by side where there is room, and else one at a time behind their names. */
function MostHeard({ songs, ranks, layout, tracksById, nav }) {
  const { styles } = useFolioTheme();
  const [part, setPart] = useState('songs');
  const [allSongs, setAllSongs] = useState(false);
  const { albums } = ranks;
  // One genre alone is not more than any other.
  const genres = ranks.genres.length > 1 ? ranks.genres : [];
  const beside = layout.contentWidth >= 720 && !layout.largeText;
  const paired = beside && albums.length > 1 && songs.length > 0;
  const atFirst = paired ? songsBeside : columnsFor(layout) > 1 ? songsBeside : songsShown;
  const songHeader = { action: songs.length > atFirst ? allSongs ? 'Ver menos' : 'Ver todo' : undefined,
    actionLabel: allSongs ? 'Ver solo las primeras' : `Ver las ${songs.length} canciones más escuchadas`, onAction: () => setAllSongs(shown => !shown) };
  const songRows = nav.renderTracks(allSongs ? songs : songs.slice(0, atFirst), songs, 'rank');

  if (beside) {
    // All the songs take the width of the page, and the albums go under them.
    const half = paired && !allSongs;
    const width = half ? Math.floor((layout.contentWidth - spacing.xxl) * .48) : layout.contentWidth;
    const covers = Math.max(3, Math.min(half ? 5 : 8, Math.round((width + spacing.md) / (half ? 132 : 164))));
    return (
      <>
        <View style={half && ui.pair}>
          {songs.length ? <View style={half && styles.grow}>
            <SectionHeader title="Canciones más escuchadas" {...songHeader} />
            {half ? <InColumns.Provider value>{songRows}</InColumns.Provider> : <Columns layout={layout}>{songRows}</Columns>}
          </View> : null}
          {albums.length ? <View style={half && { width }}>
            <SectionHeader title="Álbumes más escuchados" />
            <AlbumCovers albums={albums} width={width} columns={covers} rows={half ? 2 : 1} tracksById={tracksById} nav={nav} />
          </View> : null}
        </View>
        {genres.length ? <><SectionHeader title="Tus géneros" /><GenreLines genres={genres} layout={layout} /></> : null}
      </>
    );
  }
  const parts = [{ id: 'songs', label: 'Canciones', there: songs.length }, { id: 'albums', label: 'Álbumes', there: albums.length }, { id: 'genres', label: 'Géneros', there: genres.length }].filter(item => item.there);
  if (!parts.length) return null;
  const open = parts.some(item => item.id === part) ? part : parts[0].id;
  return (
    <>
      <SectionHeader title="Lo más escuchado" {...(open === 'songs' ? songHeader : null)} />
      {parts.length > 1 ? <TextTabs label="Lo más escuchado" items={parts} value={open} onChange={setPart} /> : null}
      <View style={ui.part}>
        {open === 'songs' ? <Columns layout={layout}>{songRows}</Columns>
          : open === 'albums' ? <AlbumCovers albums={albums} width={layout.contentWidth} columns={layout.largeText ? 2 : Math.max(3, Math.round(layout.contentWidth / 150))} rows={2} tracksById={tracksById} nav={nav} />
            : <GenreLines genres={genres} layout={layout} />}
      </View>
    </>
  );
}

/**
 * The listener's own page, lit by the song they play most. It opens with their photo inside the halo of what they have been hearing,
 * their name, three figures and their recap; then come their artists as a wall of portraits, what they hear most (songs, albums and
 * genres), and the doors to what they keep. On a wide page the halo stays in the middle, with who they are at one side and the cover of
 * their recap at the other; in the window of a computer the artists are a row that opens under the pointer, and the library and the
 * settings are along its side, and not here again.
 */
export const ProfileScreen = React.memo(function ProfileScreen({ library, summary, layout, nav, recentTracks, savedTracks, tracksById }) {
  const { styles, color } = useFolioTheme();
  const now = useClock(true, 60_000);
  const privateActive = isPrivateSession(library, now);
  const followed = library.followedArtists.filter(artist => artist.name);
  const name = library.profile.name || 'Tu perfil';
  const topArtists = useTopArtists({ summary, followed: library.followedArtists, count: artistsRanked });
  const ranks = useMemo(() => rankedListening(library.history), [library.history]);
  const openArtist = artist => {
    if (artist.unlisted) nav.searchFor(artist.name);
    else if (artist.kind === 'mb-artist') nav.openMusicBrainz(artist);
    else nav.openCreator(artist);
  };

  const ranked = useMemo(() => summary.topTracks.slice(0, songsRanked).map(entry => tracksById.get(entry.track.id) ?? entry.track).filter(entry => entry.title),
    [summary.topTracks, tracksById]);
  const topTracks = useMemo(() => ranked.slice(0, songsShown), [ranked]);
  const heroTrack = topTracks[0] ?? recentTracks[0];
  // Without music there is nothing to put at the sides of the halo.
  const beside = layout.contentWidth >= 560 && !layout.largeText && (summary.plays > 0 || layout.shortLandscape);
  const three = beside && layout.contentWidth >= roomForThree && !layout.shortLandscape && heroTrack ? threeParts(layout.contentWidth) : null;
  const halo = three?.halo ?? Math.round(layout.shortLandscape ? 248 : beside ? Math.min(332, layout.contentWidth * .42) : layout.largeText ? Math.min(240, layout.contentWidth) : Math.min(316, layout.contentWidth));
  const figures = summary.plays ? [
    [minutesLabel(summary.seconds), 'de música'],
    [numberFormat.format(summary.plays), summary.plays === 1 ? 'reproducción' : 'reproducciones'],
    [numberFormat.format(summary.topArtists.length), summary.topArtists.length === 1 ? 'artista' : 'artistas'],
  ] : null;
  const facts = figures?.map(([value, label]) => `${value} ${label}`).join(' · ') ?? null;
  const [recapOpen, setRecapOpen] = useState(false);
  // What was listened to is the only thing of the app that can be shared: as text here, and as a picture in the last chapter of Tu resumen.
  const share = () => nav.shareText([`${name} en Ondarco`, facts, topArtists[0] ? `Mi artista más escuchado: ${topArtists[0].name}` : null,
    topTracks[0] ? `Mi canción más escuchada: ${topTracks[0].title} — ${topTracks[0].artist}` : null].filter(Boolean).join('\n'), name);

  const songsCount = count => `${numberFormat.format(count)} ${count === 1 ? 'canción' : 'canciones'}`;
  const last = library.history.reduce((latest, entry) => Math.max(latest, entry.lastPlayedAt ?? 0), 0);
  const lastDay = last ? dayTitle(new Date(last), new Date(now)).toLowerCase() : null;
  const lastHeard = lastDay ? `Lo último, ${lastDay === 'hoy' || lastDay === 'ayer' ? '' : 'el '}${lastDay}` : 'Lo que escuches, por días';
  const doors = [
    { id: 'playlists', title: 'Playlists', detail: `${library.lists.length} ${library.lists.length === 1 ? 'creada' : 'creadas'}`, onPress: () => nav.openLibrarySection('Playlists'),
      cover: library.lists[0] ? <PlaylistCover list={library.lists[0]} tracksById={tracksById} size={smallCover} /> : null },
    { id: 'saved', title: 'Favoritas', detail: songsCount(savedTracks.length), onPress: () => nav.openLibrarySection('Canciones'), cover: savedTracks[0] ? <Artwork track={savedTracks[0]} size={smallCover} /> : null },
    { id: 'followed', title: 'Siguiendo', detail: followed.length ? `${followed.length} ${followed.length === 1 ? 'artista' : 'artistas'}` : 'Nadie todavía', onPress: () => nav.openLibrarySection('Artistas'), cover: followed[0] ? <CreatorAvatar creator={followed[0]} size={smallCover} /> : null },
    { id: 'history', title: 'Historial', detail: recentTracks.length ? 'Por días' : 'Vacío', onPress: nav.openHistory, cover: recentTracks[0] ? <Artwork track={recentTracks[0]} size={smallCover} /> : null },
  ];

  const ring = <ListeningHalo size={halo} profile={library.profile} days={library.listeningDays} now={now} track={heroTrack} wordsBelow={layout.largeText} onEdit={() => nav.openSettings('account')} />;
  const who = (
    <Who name={name} figures={figures} beside={beside} listed={beside && !layout.shortLandscape} width={three ? three.side : beside ? layout.contentWidth - halo - spacing.xxl : layout.contentWidth}>
      {summary.plays ? <View style={ui.actions}>
        {three ? <ActionButton hug icon="share" label="Compartir tu resumen de escucha" onPress={share}>Compartir</ActionButton> : <>
          <ActionButton hug icon="star" strong onPress={() => setRecapOpen(true)}>Tu resumen</ActionButton>
          <RoundAction icon="share" label="Compartir tu resumen de escucha" onPress={share} />
        </>}
      </View> : null}
    </Who>
  );

  return (
    <>
      <AmbientLight track={heroTrack} layout={layout} />
      {three ? <View style={[ui.heroThree, { gap: three.gap }]}>
        {who}
        {ring}
        <View style={[ui.recap, { width: three.side }]}><RecapCover track={heroTrack} year={recapTotals(library.listeningDays, now).year} size={three.cover} onPress={() => setRecapOpen(true)} /></View>
      </View> : <View style={beside ? ui.heroBeside : ui.hero}>{beside ? <>{who}{ring}</> : <>{ring}{who}</>}</View>}
      {layout.wide ? null : <View style={ui.settings}>
        <ButtonCapsule><IconButton label="Ajustes" onPress={() => nav.openSettings()}><Ionicons accessible={false} name="options-outline" size={22} color={color.ink} /></IconButton></ButtonCapsule>
      </View>}

      {privateActive ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Sesión privada activa. Abrir ${layout.desk ? 'Ajustes' : 'ajustes de privacidad'}`}
          onPress={() => nav.openSettings(layout.desk ? undefined : 'privacy')} style={({ pressed }) => [ui.banner, { backgroundColor: color.accentSoft }, pressed && styles.pressed]}>
          <Feather accessible={false} name="eye-off" size={18} color={color.accent} />
          <Text style={[styles.buttonText, styles.grow]}>Sesión privada: no se guarda lo que escuchas.</Text>
          <Feather accessible={false} name="chevron-right" size={18} color={color.accent} />
        </Pressable>
      ) : null}

      {!summary.plays ? (
        <EmptyState icon="headphones" title="Tu música aparecerá aquí" text="Escucha algo y verás tus artistas, canciones y actividad." style={ui.empty}>
          <ActionButton icon="search" strong onPress={nav.browseOnline}>Buscar música</ActionButton>
        </EmptyState>
      ) : null}

      <ArtistWall artists={topArtists} layout={layout} say={listenLabel} onArtist={openArtist} onMenu={nav.showEntryMenu} />
      <MostHeard songs={ranked} ranks={ranks} layout={layout} tracksById={tracksById} nav={nav} />

      <View style={ui.foot}>
        {!layout.onTable ? <Doors doors={doors} layout={layout} />
          : recentTracks.length ? <HistoryDoor tracks={recentTracks} detail={lastHeard} width={layout.contentWidth} onPress={nav.openHistory} /> : null}
      </View>

      <ListeningRecap visible={recapOpen} onClose={() => setRecapOpen(false)} name={library.profile.name} summary={summary}
        days={library.listeningDays} topArtists={topArtists} topTracks={topTracks} songs={ranked} topGenre={ranks.genres[0]?.name} now={now} lying={layout.shortLandscape}
        onPlay={song => nav.play(song, topTracks.length ? topTracks : [song])} onArtist={openArtist} onShare={share} />
    </>
  );
});

const ui = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.sm },
  heroBeside: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxl },
  heroThree: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  settings: { position: 'absolute', top: 0, insetInlineEnd: 0 },
  who: { minWidth: 0 },
  whoCentred: { alignSelf: 'stretch', alignItems: 'center' },
  centred: { alignItems: 'center' },
  centredText: { textAlign: 'center' },
  name: { fontFamily: fonts.display, fontWeight: 'normal' },
  figures: { flexDirection: 'row', alignSelf: 'stretch', maxWidth: 440, marginTop: spacing.lg },
  figuresBeside: { alignSelf: 'flex-start', maxWidth: '100%', marginTop: spacing.xl },
  figure: { flex: 1, minWidth: 0, paddingHorizontal: spacing.xs },
  figureBeside: { flex: 0, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 0, paddingEnd: spacing.xl },
  figureAfter: { paddingStart: spacing.xl },
  list: { maxWidth: 340, marginTop: spacing.md },
  listed: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm },
  figureValue: { ...type.title1, fontSize: 27, lineHeight: 32, fontVariant: ['tabular-nums'] },
  figureLarge: { fontSize: 34, lineHeight: 40 },
  figureLabel: { marginTop: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: '100%', marginTop: spacing.xl },
  recap: { alignItems: 'flex-end' },
  recapShade: { borderRadius: corner.xl, borderCurve: 'continuous' },
  recapWords: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.md, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  recapKicker: { ...type.kicker, color: heroColor.text },
  recapYear: { fontFamily: fonts.displayItalic, fontWeight: 'normal', letterSpacing: -1, color: heroColor.text },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: corner.lg, borderCurve: 'continuous', marginTop: spacing.lg },
  empty: { marginTop: spacing.md },
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xxl },
  part: { marginTop: spacing.sm },
  covers: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.lg },
  genre: { gap: spacing.sm, minHeight: 56, justifyContent: 'center' },
  genreWords: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  genreTime: { marginTop: 0, fontVariant: ['tabular-nums'] },
  groove: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  foot: { marginTop: spacing.xxl },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  door: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexBasis: '46%', gap: spacing.sm, minHeight: 68, paddingStart: spacing.lg, paddingEnd: spacing.md, borderRadius: corner.lg, borderCurve: 'continuous' },
  wholeRow: { flexBasis: '100%', paddingVertical: spacing.sm },
  history: { flexBasis: 'auto', gap: spacing.lg },
  lastCovers: { flexDirection: 'row', gap: spacing.sm },
});
