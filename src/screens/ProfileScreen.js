import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AmbientLight } from '../components/AmbientLight.js';
import { CreatorAvatar } from '../components/Artwork.js';
import { ActionButton, ButtonCapsule, EmptyState, IconButton, SectionHeader, SegmentedControl } from '../components/Controls.js';
import { Columns, columnsFor } from '../components/Columns.js';
import { CoverShelf, CoverTile } from '../components/CoverShelf.js';
import { ArtistShelf } from '../components/MixShelf.js';
import { longPress } from '../components/longPress.js';
import { PressableScale, useClock } from '../components/motion.js';
import { ProfileAvatar } from '../components/ProfileAvatar.js';
import { isPrivateSession } from '../library/listeningLibrary.js';
import { listeningPeriods, nameKey, rankedListening } from '../library/listeningStats.js';
import { PlaylistCover, playlistTone } from '../library/PlaylistCover.js';
import { useYouTubeHome } from '../library/useYouTubeHome.js';
import { ListeningRecap } from './ListeningRecap.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { corner, elevation, fonts, spacing, type } from '../theme/tokens.js';

const numberFormat = new Intl.NumberFormat('es');
const photoSize = 72;
const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric' });
const shortDate = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const monthName = new Intl.DateTimeFormat('es', { month: 'short' });
const monthLong = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });
const periods = [{ id: 'day', label: 'Día' }, { id: 'week', label: 'Semana' }, { id: 'month', label: 'Mes' }];
const chartHeight = 132;
// How many of the most listened songs show at first, and how many there are at most.
const songsShown = 5;
const songsRanked = 25;

function minutesLabel(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 600) return `${numberFormat.format(Math.round(minutes / 60))} h`;
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${numberFormat.format(minutes)} min`;
}

/** Time listened, or the number of plays while it is still under a minute ("0 min" says nothing). */
function listenLabel(seconds, plays) {
  return seconds >= 60 || !plays ? minutesLabel(seconds) : `${plays} ${plays === 1 ? 'reproducción' : 'reproducciones'}`;
}

/**
 * "Tu actividad": listening time per day, week or month as a bar chart, one series in the accent colour.
 * The latest period is selected; tapping a bar shows its time and plays above the chart.
 */
function ActivityChart({ days, now }) {
  const { styles, color } = useFolioTheme();
  const [unit, setUnit] = useState('day');
  const [picked, setPicked] = useState(null);
  const rows = useMemo(() => listeningPeriods(days, unit, now, 7).reverse(), [days, unit, now]);
  if (!days || !Object.keys(days).length) return null;
  const peak = Math.max(1, ...rows.map(row => row.seconds));
  const selected = rows.find(row => row.key === picked) ?? rows.at(-1);
  const name = row => (unit === 'month' ? monthLong.format(row.at) : unit === 'week' ? 'Semana del ' + shortDate.format(row.at) : dayFormat.format(row.at));
  const tick = row => (unit === 'month' ? monthName.format(row.at) : unit === 'week' ? shortDate.format(row.at) : dayFormat.format(row.at));
  return (
    <>
      <SectionHeader title="Tu actividad" caption="Tiempo de escucha" />
      <SegmentedControl label="Período de escucha" value={unit} onChange={value => { setUnit(value); setPicked(null); }} items={periods} />
      <View style={ui.chart}>
        <View accessibilityLiveRegion="polite" style={ui.chartHeadline}>
          <Text style={[styles.title, ui.chartValue]}>{minutesLabel(selected.seconds)}</Text>
          <Text style={styles.muted}>{name(selected)} · {numberFormat.format(selected.plays)} {selected.plays === 1 ? 'reproducción' : 'reproducciones'}</Text>
        </View>
        <View style={[ui.plot, { height: chartHeight, borderBottomColor: color.line }]}>
          {rows.map(row => {
            const active = row.key === selected.key;
            // A day without music keeps a low stub, so the week still reads as a scale and not as one lone bar.
            const height = row.seconds ? Math.max(6, Math.round(chartHeight * row.seconds / peak)) : 4;
            return (
              <Pressable key={row.key} onPress={() => setPicked(row.key)} style={ui.column} accessibilityRole="button"
                accessibilityState={{ selected: active }} accessibilityLabel={`${name(row)}: ${minutesLabel(row.seconds)}, ${row.plays} reproducciones`}>
                <View style={[ui.bar, { height, backgroundColor: row.seconds ? color.accent : color.line, opacity: active || !row.seconds ? 1 : .42 }]} />
              </Pressable>
            );
          })}
        </View>
        <View style={ui.ticks}>
          {rows.map(row => (
            <Text key={row.key} style={[styles.faint, ui.tick, row.key === selected.key && { color: color.ink }]} numberOfLines={1}>{tick(row)}</Text>
          ))}
        </View>
      </View>
    </>
  );
}

/** "Artistas más escuchados": real portraits, each with its rank set in the display face. */
function TopArtists({ artists, size, onArtist, onMenu }) {
  const { styles, color } = useFolioTheme();
  const edge = useShelfEdge();
  if (!artists.length) return null;
  return (
    <>
      <SectionHeader title="Artistas más escuchados" />
      <FlatList horizontal data={artists} keyExtractor={artist => artist.key} showsHorizontalScrollIndicator={false}
        style={edge.style} contentContainerStyle={[ui.rankShelf, edge.content]} initialNumToRender={4} windowSize={3}
        renderItem={({ item, index }) => (
          <PressableScale accessibilityRole={item.readOnly ? undefined : 'button'} disabled={item.readOnly} onPress={() => onArtist(item)}
            {...longPress(item.readOnly ? undefined : () => onMenu(item))}
            accessibilityLabel={`Número ${index + 1}: ${item.name}, ${listenLabel(item.seconds, item.plays)}`} style={{ width: size }}>
            <View>
              <CreatorAvatar creator={item} size={size} />
              {/* On a disc of the page's own colour, so it reads over any portrait. */}
              <View style={[ui.rank, { backgroundColor: color.paper }]}>
                <Text style={[ui.rankText, { color: color.ink }]} maxFontSizeMultiplier={1.2}>{index + 1}</Text>
              </View>
            </View>
            <Text style={[styles.releaseTitle, ui.centered]} numberOfLines={1}>{item.name}</Text>
            <Text style={[styles.muted, ui.centered]} numberOfLines={1}>{listenLabel(item.seconds, item.plays)}</Text>
          </PressableScale>
        )} />
    </>
  );
}

/** A ranked list (albums, genres) as numbered rows, without a box around them. */
function Ranking({ title, entries }) {
  const { styles, color } = useFolioTheme();
  if (!entries.length) return null;
  return (
    <>
      <SectionHeader title={title} />
      {entries.slice(0, 5).map((entry, index) => (
        <View key={entry.key} style={ui.rankRow}>
          <Text style={[ui.rankNumber, { color: index ? color.faint : color.accent }]}>{index + 1}</Text>
          <View style={styles.grow}>
            <Text style={styles.trackTitle} numberOfLines={1}>{entry.name}</Text>
            {entry.detail ? <Text style={styles.muted} numberOfLines={1}>{entry.detail}</Text> : null}
          </View>
          <Text style={styles.muted}>{listenLabel(entry.seconds, entry.plays)}</Text>
        </View>
      ))}
    </>
  );
}

/**
 * Who the listener is, in one row: their photo, their name with what they keep, and the page's buttons in a capsule of glass.
 * With very large text the name goes under the row. Without `onSettings` the settings are somewhere else on the screen.
 */
function ProfileHeader({ name, counts, profile, stacked, onShare, onSettings }) {
  const { styles, color } = useFolioTheme();
  const who = (
    <View style={styles.grow}>
      <Text accessibilityRole="header" style={styles.title} numberOfLines={stacked ? 2 : 1} adjustsFontSizeToFit={!stacked} minimumFontScale={.6}>{name}</Text>
      <Text style={styles.muted} numberOfLines={stacked ? undefined : 2}>{counts}</Text>
    </View>
  );
  return (
    <>
      <View style={ui.header}>
        {/* An opaque disc under the photo, so the light of the cover does not show through its tint. */}
        <View style={[elevation(1, color), { borderRadius: photoSize / 2, backgroundColor: color.dark }]}><ProfileAvatar profile={profile} size={photoSize} /></View>
        {stacked ? <View style={styles.grow} /> : who}
        {onShare || onSettings ? <ButtonCapsule>
          {onShare ? <IconButton icon="share" iconSize={19} label="Compartir tu resumen de escucha" onPress={onShare} /> : null}
          {onSettings ? <IconButton label="Ajustes" onPress={onSettings}><Ionicons accessible={false} name="options-outline" size={22} color={color.ink} /></IconButton> : null}
        </ButtonCapsule> : null}
      </View>
      {stacked ? <View style={ui.headerRow}>{who}</View> : null}
    </>
  );
}

/**
 * The listener's own page, lit by the song they play most: their photo and name, three figures of their listening, and their
 * recap; then their top artists with real portraits, top songs, listening activity as a chart, top albums and genres,
 * playlists, recent listening and the artists they follow. Settings live behind the sliders, or in the sidebar where there is one.
 * In the window of a computer the playlists and the artists they follow are along its side, and not here again.
 */
export const ProfileScreen = React.memo(function ProfileScreen({ library, summary, layout, nav, recentTracks, savedTracks, tracksById }) {
  const { styles, color } = useFolioTheme();
  const now = useClock(true, 60_000);
  const privateActive = isPrivateSession(library, now);
  const followed = library.followedArtists.filter(artist => artist.name);
  const name = library.profile.name || 'Tu perfil';
  // YouTube Music already knows these artists for Home; its portraits replace the initials.
  const youtube = useYouTubeHome({ summary, recentTracks, enabled: true });
  const ranks = useMemo(() => rankedListening(library.history), [library.history]);
  const openArtist = artist => (artist.kind === 'mb-artist' ? nav.openMusicBrainz(artist) : nav.openCreator(artist));

  const topArtists = useMemo(() => {
    const known = [...youtube.artists, ...library.followedArtists];
    return summary.topArtists.slice(0, 10).map(artist => {
      const match = known.find(entry => artist.id && entry.id === artist.id) ?? known.find(entry => nameKey(entry.name) === nameKey(artist.name));
      return { ...artist, ...match, name: match?.name ?? artist.name, seconds: artist.seconds, plays: artist.plays,
        key: artist.id ?? 'local:' + artist.name,
        id: match?.id ?? artist.id, readOnly: !(match?.id ?? artist.id) };
    });
  }, [summary.topArtists, youtube.artists, library.followedArtists]);
  const ranked = useMemo(() => summary.topTracks.slice(0, songsRanked).map(entry => tracksById.get(entry.track.id) ?? entry.track).filter(entry => entry.title),
    [summary.topTracks, tracksById]);
  const topTracks = useMemo(() => ranked.slice(0, songsShown), [ranked]);
  const [allSongs, setAllSongs] = useState(false);
  const heroTrack = topTracks[0] ?? recentTracks[0];
  // In the window of a computer what is told of the listener goes side by side.
  const roomy = layout.desk && !layout.largeText && layout.contentWidth >= 600;
  const inRow = columnsFor(layout);
  const songsAtFirst = inRow > 1 ? 6 : songsShown;
  const tile = layout.desk ? layout.shelfArtSize : Math.round(layout.shelfArtSize * .82);
  const counts = [
    `${library.lists.length} ${library.lists.length === 1 ? 'playlist' : 'playlists'}`,
    `${savedTracks.length} ${savedTracks.length === 1 ? 'favorita' : 'favoritas'}`,
  ].join(', ');
  const figures = summary.plays ? [
    [minutesLabel(summary.seconds), 'de música'],
    [numberFormat.format(summary.plays), summary.plays === 1 ? 'reproducción' : 'reproducciones'],
    [numberFormat.format(summary.topArtists.length), summary.topArtists.length === 1 ? 'artista' : 'artistas'],
  ] : null;
  const facts = figures?.map(([value, label]) => `${value} ${label}`).join(' · ') ?? null;
  const [recapOpen, setRecapOpen] = useState(false);
  const share = () => nav.shareText([`${name} en Ondarco`, facts, topArtists[0] ? `Mi artista más escuchado: ${topArtists[0].name}` : null,
    topTracks[0] ? `Mi canción más escuchada: ${topTracks[0].title} — ${topTracks[0].artist}` : null].filter(Boolean).join('\n'), name);

  return (
    <>
      <AmbientLight track={heroTrack} layout={layout} />
      <ProfileHeader name={name} counts={counts} profile={library.profile} stacked={layout.largeText} onShare={summary.plays ? share : undefined}
        onSettings={layout.wide ? undefined : () => nav.openSettings()} />
      <View style={roomy && ui.headBeside}>
      {figures ? <View style={[ui.figures, roomy && styles.grow]}>
        {figures.map(([value, label]) => (
          <View key={label} accessible accessibilityLabel={`${value} ${label}`} style={ui.figure}>
            <Text style={[ui.figureValue, { color: color.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}>{value}</Text>
            <Text style={styles.muted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} maxFontSizeMultiplier={1.2}>{label}</Text>
          </View>
        ))}
      </View> : null}
      <View style={[ui.actions, roomy && ui.actionsBeside]}>
        {summary.plays ? <ActionButton icon="star" strong style={[ui.action, layout.largeText && ui.wholeRow]} onPress={() => setRecapOpen(true)}>Tu resumen</ActionButton> : null}
        <ActionButton style={summary.plays ? [ui.action, layout.largeText && ui.wholeRow] : undefined} onPress={() => nav.openSettings('account')}>Editar perfil</ActionButton>
      </View>
      </View>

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

      <TopArtists artists={topArtists} size={Math.min(layout.desk ? 148 : 128, Math.max(92, Math.round(layout.shelfArtSize * (layout.desk ? .78 : .66))))} onArtist={openArtist} onMenu={nav.showEntryMenu} />

      {topTracks.length ? <>
        <SectionHeader title="Canciones más escuchadas" action={ranked.length > songsAtFirst ? allSongs ? 'Ver menos' : 'Ver todo' : undefined}
          actionLabel={allSongs ? 'Ver solo las primeras' : `Ver las ${ranked.length} canciones más escuchadas`} onAction={() => setAllSongs(shown => !shown)} />
        <Columns layout={layout}>{nav.renderTracks(allSongs ? ranked : ranked.slice(0, songsAtFirst), ranked, false, 'rank')}</Columns>
      </> : null}

      <View style={roomy && [ui.beside, layout.contentWidth < 960 && ui.besideWrapped]}>
        <View style={roomy && [ui.told, layout.contentWidth < 960 && ui.toldWhole]}><ActivityChart days={library.listeningDays} now={now} /></View>
        {ranks.albums.length ? <View style={roomy && ui.told}><Ranking title="Tus álbumes" entries={ranks.albums} /></View> : null}
        {ranks.genres.length ? <View style={roomy && ui.told}><Ranking title="Tus géneros" entries={ranks.genres} /></View> : null}
      </View>

      {library.lists.length && !layout.onTable ? <>
        <SectionHeader title="Tus playlists" action="Biblioteca" actionLabel="Abrir tus playlists" onAction={() => nav.openLibrarySection('Playlists')} />
        <View style={ui.playlists}>
          {library.lists.slice(0, layout.desk ? layout.shelfCount : 6).map(list => (
            <CoverTile key={list.id} opens tone={() => playlistTone(list, tracksById)} title={list.title} detail={`${list.ids.length} ${list.ids.length === 1 ? 'canción' : 'canciones'}`}
              size={tile} label={`Abrir ${list.title}`} onPress={() => nav.openPlaylist(list.id)} onLongPress={() => nav.showEntryMenu(list)}
              cover={<PlaylistCover list={list} tracksById={tracksById} size={tile} />} />
          ))}
        </View>
      </> : null}

      {recentTracks.length ? <>
        <SectionHeader title="Escuchado recientemente" action="Historial" actionLabel="Ver el historial por días" onAction={nav.openHistory} />
        <CoverShelf entries={recentTracks.slice(0, 12)} size={tile} playable onSelect={entry => nav.play(entry, recentTracks)} onLongPress={nav.showTrackOptions} />
      </> : null}

      {layout.onTable ? null : <ArtistShelf title="Siguiendo" artists={followed.map(artist => ({ ...artist, detail: 'Artista' }))} layout={layout} onArtist={openArtist} onMenu={nav.showEntryMenu} />}

      <ListeningRecap visible={recapOpen} onClose={() => setRecapOpen(false)} name={library.profile.name} summary={summary}
        days={library.listeningDays} topArtists={topArtists} topTracks={topTracks} songs={ranked} topGenre={ranks.genres[0]?.name} now={now} lying={layout.shortLandscape}
        onPlay={song => nav.play(song, topTracks.length ? topTracks : [song])} onArtist={openArtist} onShare={share} />
    </>
  );
});

const ui = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerRow: { flexDirection: 'row', marginTop: spacing.md },
  centered: { textAlign: 'center' },
  figures: { flexDirection: 'row', maxWidth: 520, gap: spacing.sm, marginTop: spacing.xl },
  figure: { flex: 1, minWidth: 0 },
  figureValue: { ...type.title1, fontSize: 30, lineHeight: 36, fontVariant: ['tabular-nums'] },
  // Two of the same width, that go one under the other where their words do not fit.
  actions: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: 520, gap: spacing.sm, marginTop: spacing.lg },
  action: { flexGrow: 1, flexBasis: 132, justifyContent: 'center' },
  wholeRow: { flexBasis: '100%' },
  headBeside: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.xl },
  actionsBeside: { width: 320 },
  beside: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xxl },
  besideWrapped: { flexWrap: 'wrap', rowGap: 0 },
  told: { flex: 1, minWidth: 0 },
  toldWhole: { flexBasis: '100%', flexGrow: 0, flexShrink: 0 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: corner.lg, borderCurve: 'continuous', marginTop: spacing.lg },
  empty: { marginTop: spacing.md },
  rankShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  rank: { position: 'absolute', left: -2, bottom: -2, minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontFamily: fonts.displayItalic, fontSize: 24, lineHeight: 28, fontWeight: 'normal' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  rankNumber: { width: 28, fontFamily: fonts.mono, fontSize: 15, fontWeight: 'normal', textAlign: 'center' },
  chart: { marginTop: spacing.md, gap: spacing.sm },
  chartHeadline: { gap: 2 },
  chartValue: { fontVariant: ['tabular-nums'] },
  plot: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 34, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderCurve: 'continuous' },
  ticks: { flexDirection: 'row', gap: spacing.xs },
  tick: { flex: 1, textAlign: 'center', fontSize: 11 },
  playlists: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
