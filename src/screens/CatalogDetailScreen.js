import React, { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { showAlert } from '../components/AppAlert.js';
import Feather from '@expo/vector-icons/Feather';
import { CatalogResults } from '../catalog/CatalogResults.js';
import { useQuery } from '@tanstack/react-query';
import { getBrowseShelves } from '../services/youtubeMusic.js';
import { MusicShelf } from '../components/MusicShelves.js';
import { ShelfSkeleton } from '../components/Skeletons.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { OnceArrived } from '../components/arrival.js';
import { AlbumTitle } from '../components/AlbumTitle.js';
import { AliveCover } from '../components/AliveCover.js';
import { AmbientLight } from '../components/AmbientLight.js';
import { Artwork, ArtworkCollage, artworkSource, artworkTone } from '../components/Artwork.js';
import { ActionButton, BackButton, GlassButton, TextButton } from '../components/Controls.js';
import { GenreArt, genreHue, genreLook } from '../components/GenreArt.js';
import { CoverHeading, CoverPage, ImmersivePage, PictureTheme, TopActions } from '../components/ImmersivePage.js';
import { mixCollections } from '../components/MixShelf.js';
import { PageAction, PageActions, SmartShuffle } from '../components/PageActions.js';
import { totalDuration } from '../library/playlistText.js';
import { usePrepareFirst } from '../playback/usePrepareFirst.js';
import { useFolioTheme } from '../theme/appearance.js';
import { sheetPicture } from '../theme/layout.js';
import { elevation, spacing } from '../theme/tokens.js';
import { heroSize } from './heroSize.js';

function count(value, singular, plural) {
  return `${value} ${value === 1 ? singular : plural}`;
}

/**
 * A centred hero on phones and a side-by-side hero on tablets, shared by albums, mixes and genres. In the window of a computer
 * the buttons (`children`) are beside the cover too, and the light of it is over the page (`light`). The title of an album is in letters that
 * go with what it is about (`album`, for AlbumTitle.js).
 */
function Hero({ layout, cover, light, album = undefined, overline, title, subtitle, onSubtitle, meta, description, children }) {
  const { styles, color } = useFolioTheme();
  const [expanded, setExpanded] = useState(false);
  const wide = layout.wide;
  const beside = layout.desk && wide;
  const { name, note } = splitTitle(title);
  return (
    <>
    {beside ? <AmbientLight track={light} layout={layout} /> : null}
    <View style={[ui.hero, wide && ui.heroWide]}>
      <View style={[elevation(2, color), ui.coverShadow]}>{cover}</View>
      <View style={[ui.heroCopy, wide && ui.heroCopyWide]}>
        {overline ? <Text style={styles.overline}>{overline}</Text> : null}
        {album ? <AlbumTitle album={album} name={name} centered={!wide} width={Math.min(600, layout.contentWidth * (wide ? .6 : 1))} picture={artworkTone(light)} plain={[styles.title, !wide && ui.centered]} lines={4} />
          : <Text accessibilityRole="header" style={[styles.title, !wide && ui.centered]}>{title}</Text>}
        {album && note ? <Text style={[styles.muted, !wide && ui.centered]}>{note}</Text> : null}
        {subtitle ? onSubtitle ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Ver artista ' + subtitle} onPress={onSubtitle} hitSlop={6}
            style={({ pressed }) => [ui.subtitleLink, pressed && styles.pressed]}>
            <Text style={[styles.featureArtist, styles.accent]}>{subtitle}</Text>
            <Feather accessible={false} name="chevron-right" size={16} color={color.accent} />
          </Pressable>
        ) : <Text style={[styles.featureArtist, !wide && ui.centered]}>{subtitle}</Text> : null}
        {meta ? <Text style={[styles.muted, !wide && ui.centered]}>{meta}</Text> : null}
        {description ? <>
          <Text style={[styles.intro, ui.description, !wide && ui.centered]} numberOfLines={expanded ? undefined : beside ? 2 : 3}>{description}</Text>
          {description.length > 140 ? <TextButton onPress={() => setExpanded(value => !value)}>{expanded ? 'Menos' : 'Más'}</TextButton> : null}
        </> : null}
        {beside ? <View style={ui.actionsBeside}>{children}</View> : null}
      </View>
    </View>
    {beside ? <View style={ui.after} /> : <View style={ui.actions}>{children}</View>}
    </>
  );
}

/** The way back and the page's menu, over a plain header. */
function PlainBar({ nav, options }) {
  return <View style={ui.bar}><BackButton onPress={nav.goBack} />{options}</View>;
}

function openExternal(url, failure) {
  Linking.openURL(url).catch(() => showAlert(failure));
}

/** The text of an album or a playlist, cut to a few lines (`most`). */
function Description({ children, most = 3 }) {
  const { styles } = useFolioTheme();
  const [expanded, setExpanded] = useState(false);
  if (!children) return null;
  return (
    <View style={ui.about}>
      <Text style={[styles.intro, ui.description]} numberOfLines={expanded ? undefined : most}>{children}</Text>
      {children.length > 140 ? <TextButton onPress={() => setExpanded(value => !value)}>{expanded ? 'Menos' : 'Más'}</TextButton> : null}
    </View>
  );
}

/** `immersive` fills the top of the page with the cover; it is then the whole page, and not part of one. */
function CollectionDetail({ entry, layout, nav, actions, library, immersive, frame, bottomInset }) {
  const providerId = entry.providerId ?? 'audius';
  const device = providerId === 'local';
  const remote = useCatalogResults({ providerId, mode: 'collection', entityId: entry.id, enabled: !device });
  const tracks = device ? entry.tracks : remote.entries;
  usePrepareFirst(nav, tracks[0]);
  const album = entry.kind === 'album' || device;
  const saved = library.savedAlbums.some(item => item.id === entry.id);
  const year = entry.releaseYear ?? (entry.releaseDate ? new Date(entry.releaseDate).getUTCFullYear() : null);
  const complete = device || (!remote.request.hasNextPage && !remote.request.isPending);
  const total = entry.trackCount ?? tracks.length;
  const duration = complete ? totalDuration(tracks) : null;
  const songs = useMemo(() => tracks.map(track => track.title), [tracks]);
  const about = album ? { title: entry.title, artist: entry.artist ?? tracks[0]?.artist, year, songs, ready: device || !remote.request.isPending, own: device } : undefined;
  const creator = entry.creatorId ? { creatorId: entry.creatorId, artist: entry.artist, providerId }
    : tracks.find(track => track.creatorId && track.artist === entry.artist);
  const size = heroSize(layout);
  const kind = album ? 'Álbum' : 'Playlist';
  const facts = [year, total ? count(total, 'canción', 'canciones') : null, duration];
  const openCreator = creator ? () => nav.openCreator({ id: creator.creatorId, name: creator.artist,
    handle: creator.creatorHandle, verified: creator.creatorVerified, providerId: creator.providerId ?? providerId }) : undefined;
  const canSave = (providerId === 'audius' && entry.kind === 'album') || providerId === 'youtube';
  const saveLabel = saved ? 'Quitar de tu biblioteca' : `Guardar ${album ? 'el álbum' : 'la playlist'} en tu biblioteca`;
  const options = <GlassButton icon="more-horizontal" label={`Opciones de ${entry.title}`}
    onPress={() => nav.showEntryMenu({ ...entry, creatorId: creator?.creatorId, artist: entry.artist ?? creator?.artist }, { songs: tracks })} />;
  const buttons = (
    <PageActions of={entry.title} tracks={tracks} nav={nav} plain={layout.wide ? 'start' : immersive ? undefined : 'center'} picture={immersive ? undefined : artworkTone(entry)}>
      <SmartShuffle tracks={tracks} nav={nav} />
      {canSave ? <PageAction icon={saved ? 'checkmark-circle' : 'add'} label={saveLabel} selected={saved} disabled={!actions.editable} onPress={() => actions.toggleAlbum(entry)} /> : null}
    </PageActions>
  );
  const list = (
    <>
      {device ? nav.renderTracks(tracks, tracks, true)
        : <CatalogResults providerId={providerId} mode="collection" entityId={entry.id} renderTracks={nav.renderTracks} onPlay={nav.play}
          onOpenCollection={nav.openCollection} onOpenCreator={nav.openCreator} numbered={album} hideHeading />}
      {entry.creditUrl ? <View style={ui.footer}>
        <ActionButton icon="external-link" role="link" onPress={() => openExternal(entry.creditUrl, 'No se pudo abrir el catálogo')}>
          Ver en la web
        </ActionButton>
      </View> : null}
    </>
  );
  if (immersive) {
    const art = artworkSource(entry, layout.contentWidth) || !tracks[0] ? entry : tracks[0];
    return (
      <PictureTheme enabled {...artworkTone(art)}>
        <CoverPage layout={layout} alive={{ track: art }} onBack={nav.goBack} frame={frame} bottomInset={bottomInset} title={entry.title}
          cover={size => <Artwork track={art} size={size} radius={0} highResolution />}
          heading={<CoverHeading title={entry.title} album={about} subtitle={entry.artist} onSubtitle={openCreator} meta={[kind, ...facts].filter(Boolean).join(' · ')}
            artist={creator && entry.artist ? { id: creator.creatorId, name: entry.artist, providerId: creator.providerId ?? providerId } : undefined}>{layout.onTable ? <Description most={2}>{entry.description}</Description> : null}{buttons}</CoverHeading>}
          actions={<TopActions>{options}</TopActions>}>
          {layout.onTable ? null : <Description>{entry.description}</Description>}
          {list}
        </CoverPage>
      </PictureTheme>
    );
  }
  return (
    <>
      <PlainBar nav={nav} options={options} />
      <Hero layout={layout} cover={<AliveCover track={entry} size={size}><Artwork track={entry} size={size} /></AliveCover>} light={entry} album={about} overline={kind} title={entry.title}
        subtitle={entry.artist} onSubtitle={openCreator} meta={facts.filter(Boolean).join(' · ')} description={entry.description}>{buttons}</Hero>
      {list}
    </>
  );
}

function MixDetail({ entry, layout, nav, actions, library, immersive, frame, bottomInset }) {
  usePrepareFirst(nav, entry.tracks[0]);
  // The playlist it has been saved as: a mix changes by itself, its copy does not.
  const [copy, setCopy] = useState(null);
  const kept = library.lists.some(list => list.id === copy);
  const first = entry.artwork?.[0] ?? entry.tracks[0];
  const options = <GlassButton icon="more-horizontal" label={`Opciones de ${entry.title}`} onPress={() => nav.showEntryMenu(entry, { songs: entry.tracks })} />;
  const buttons = (
    <PageActions of={entry.title} tracks={entry.tracks} nav={nav} plain={layout.wide ? 'start' : immersive ? undefined : 'center'} picture={immersive || !first ? undefined : artworkTone(first)}>
      <SmartShuffle tracks={entry.tracks} nav={nav} />
      <PageAction icon={kept ? 'checkmark-circle' : 'add'} label={kept ? 'Abrir la playlist que has guardado' : 'Guardar como playlist'} selected={kept}
        disabled={!actions.editable || !entry.tracks.length} onPress={() => (kept ? nav.openPlaylist(copy) : setCopy(nav.saveMix(entry)))} />
    </PageActions>
  );
  const size = heroSize(layout, 240);
  const description = entry.caption ?? mixCollections.find(item => item.id === entry.id)?.caption
    ?? (entry.id === 'forYou' ? 'Música nueva de los artistas y géneros que escuchas.' : null);
  const meta = [count(entry.tracks.length, 'canción', 'canciones'), totalDuration(entry.tracks)].filter(Boolean).join(' · ');
  if (immersive) {
    const art = entry.artwork?.length ? entry.artwork : entry.tracks;
    return (
      <PictureTheme enabled {...artworkTone(art[0])}>
        <CoverPage layout={layout} alive={{ tracks: art }} onBack={nav.goBack} frame={frame} bottomInset={bottomInset} title={entry.title} cover={size => <ArtworkCollage tracks={art} size={size} radius={0} highResolution />}
          heading={<CoverHeading title={entry.title} subtitle={entry.kind ?? 'Hecho para ti'} meta={meta}>{layout.onTable ? <Description most={2}>{description}</Description> : null}{buttons}</CoverHeading>}
          actions={<TopActions>{options}</TopActions>}>
          {layout.onTable ? null : <Description>{description}</Description>}
          {nav.renderTracks(entry.tracks)}
        </CoverPage>
      </PictureTheme>
    );
  }
  return (
    <>
      <PlainBar nav={nav} options={options} />
      <Hero layout={layout} cover={<AliveCover tracks={entry.tracks} size={size}><ArtworkCollage tracks={entry.tracks} size={size} /></AliveCover>} light={entry.tracks[0]}
        overline={entry.kind ?? 'Hecho para ti'} title={entry.title} meta={meta} description={description}>{buttons}</Hero>
      {nav.renderTracks(entry.tracks)}
    </>
  );
}

// A genre has no picture: its page takes the colour of its tile.
const noPicture = [];
// How tall its drawing is on a phone, of the width and at most of the height of the screen.
const genreHead = { ofWidth: .84, ofHeight: .4 };

/**
 * The page of a genre or a mood, which opens from its tile: the drawing of the tile fills its head (GenreArt), in its colour and with its
 * name large over the foot. Without the room for it (`immersive`) it has a plain header.
 */
function GenrePage({ look, title, meta, buttons, layout, nav, immersive, frame, bottomInset, children }) {
  const { styles, scheme, reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  if (!immersive) return (
    <>
      <BackButton onPress={nav.goBack} />
      <View style={ui.genreHeader}>
        <View style={[ui.genreSwatch, { backgroundColor: genreHue(look) }]} />
        <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
        <Text style={styles.muted}>{meta}</Text>
      </View>
      {buttons ? <View style={ui.actions}>{buttons}</View> : null}
      {children}
    </>
  );
  const beside = layout.lying ? sheetPicture(layout, height) : undefined;
  const tall = beside ?? Math.round(Math.min(width * genreHead.ofWidth, height * genreHead.ofHeight));
  return (
    <PictureTheme enabled urls={noPicture} fallback={genreHue(look)}>
      <ImmersivePage layout={layout} frame={frame} bottomInset={bottomInset} onBack={nav.goBack} title={title} pictureHeight={tall} pictureWidth={beside} plain fade={.62}
        picture={<GenreArt look={look} scheme={scheme} width={beside ?? width} sweep={Boolean(beside) && !reduceMotion} />}
        heading={<CoverHeading title={title} meta={meta}>{buttons}</CoverHeading>}>
        {children}
      </ImmersivePage>
    </PictureTheme>
  );
}

function GenreDetail({ genre, look, ...page }) {
  const { layout, nav, immersive } = page;
  const trend = useCatalogResults({ mode: 'genre', query: genre });
  usePrepareFirst(nav, trend.entries[0]);
  const title = genre || 'Todos los géneros';
  return (
    <GenrePage {...page} look={look ?? genreLook(title)} title={title} meta="Lo que más suena ahora"
      buttons={<PageActions of={title} tracks={trend.entries} nav={nav} plain={layout.wide ? 'start' : immersive ? undefined : 'center'} />}>
      <CatalogResults mode="genre" query={genre} layout={layout} renderTracks={nav.renderTracks} onPlay={nav.play} hideHeading />
    </GenrePage>
  );
}

// The shelves there is room for in the screen, under the head of the page.
const firstShelves = 2;

/** A mood or a genre of the catalogue ("Calma", "Ejercicio"…): its playlists, shelf by shelf. */
function ShelvesDetail({ mood, ...page }) {
  const { styles } = useFolioTheme();
  const { layout, nav } = page;
  const shelves = useQuery({ queryKey: ['ytm-browse', mood.browseId, mood.params], staleTime: 30 * 60_000,
    queryFn: ({ signal }) => getBrowseShelves(mood.browseId, mood.params, { signal }) });
  const total = shelves.data?.reduce((sum, shelf) => sum + shelf.entries.length, 0);
  return (
    <GenrePage {...page} look={mood.look ?? genreLook(mood.title)} title={mood.title} meta={total ? count(total, 'playlist', 'playlists') : 'Playlists'}>
      {shelves.isPending && shelves.isPaused ? <Text accessibilityLiveRegion="polite" style={styles.intro}>Sin conexión. Las playlists aparecerán al reconectar.</Text>
        : shelves.isPending ? <ShelfSkeleton size={layout.shelfArtSize} label={`Cargando ${mood.title}`} />
        : shelves.isError ? <TextButton onPress={() => shelves.refetch()}>No se pudo consultar el catálogo. Reintentar</TextButton>
          : shelves.data.map((shelf, at) => {
            const drawn = <MusicShelf key={shelf.title} title={shelf.title} entries={shelf.entries} layout={layout} nav={nav} />;
            return at < firstShelves ? drawn : <OnceArrived key={shelf.title}>{drawn}</OnceArrived>;
          })}
    </GenrePage>
  );
}

/** The page of a genre, by what it is made of. */
function Genre({ detail, ...page }) {
  return detail.type === 'shelves' ? <ShelvesDetail {...page} mood={detail.mood} /> : <GenreDetail {...page} genre={detail.genre} look={detail.look} />;
}
const isGenre = detail => detail.type === 'shelves' || detail.type === 'genre';

/** An album, playlist, mix or genre on a phone or a computer, edge to edge: it scrolls by itself. */
export function CollectionScreen({ detail, ...props }) {
  return isGenre(detail) ? <Genre {...props} detail={detail} immersive />
    : detail.type === 'mix' ? <MixDetail {...props} entry={detail.entry} immersive /> : <CollectionDetail {...props} entry={detail.entry} immersive />;
}

export function CatalogDetailScreen({ detail, library, layout, nav, actions }) {
  const { type, entry } = detail;
  return isGenre(detail) ? <Genre detail={detail} layout={layout} nav={nav} />
    : type === 'mix' ? <MixDetail entry={entry} layout={layout} nav={nav} actions={actions} library={library} />
      : <CollectionDetail entry={entry} layout={layout} nav={nav} actions={actions} library={library} />;
}

const ui = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  heroWide: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xl },
  coverShadow: { borderRadius: 16 },
  heroCopy: { alignItems: 'center', gap: spacing.xs, maxWidth: 600, alignSelf: 'stretch' },
  heroCopyWide: { alignItems: 'flex-start', flex: 1 },
  centered: { textAlign: 'center' },
  subtitleLink: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 },
  description: { marginVertical: 0 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  actions: { marginTop: spacing.lg, marginBottom: spacing.sm },
  actionsBeside: { marginTop: spacing.md, alignSelf: 'stretch' },
  after: { height: spacing.lg },
  about: { marginTop: spacing.xs, maxWidth: 640 },
  footer: { marginTop: spacing.xl },
  genreHeader: { marginTop: spacing.sm },
  genreSwatch: { width: 44, height: 6, borderRadius: 3, marginBottom: spacing.md },
});
