import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useQuery } from '@tanstack/react-query';
import { formatTime } from '../catalog/catalog.js';
import { countryNames } from '../catalog/countryNames.js';
import { Artwork, artworkTone } from '../components/Artwork.js';
import { ActionButton, BackButton, Chip, GlassButton, ListGroup, PlayButton, RoundAction, SectionHeader, SettingRow, TextButton } from '../components/Controls.js';
import { CoverHeading, CoverPage, ImmersivePage, PictureTheme, TopActions, useEdgeToEdge } from '../components/ImmersivePage.js';
import { PageAction, PageActions, SmartShuffle } from '../components/PageActions.js';
import { CoverTile } from '../components/CoverShelf.js';
import { CreditLines } from '../components/SongCard.js';
import { releaseDay } from '../components/songFile.js';
import { RowSkeleton } from '../components/Skeletons.js';
import { findPlayableSource, findPlayableSources, withMusicBrainzArtwork } from '../services/audioSourceService.js';
import {
  getArtist, getArtistImage, getArtistRecordings, getArtistReleaseGroups, getRecording, getReleaseGroup, isBusy, musicBrainzLinks,
} from '../services/musicBrainzService.js';
import { discographySections } from '../services/discography.js';
import { isSameRecording } from '../services/recordingMatch.js';
import { getMusicEntity, rememberMusicEntities } from '../library/deviceLibrary.js';
import { isPrivateSession } from '../library/listeningLibrary.js';
import { usePrepareFirst } from '../playback/usePrepareFirst.js';
import { GlassSurface, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { useLayout } from '../theme/useLayout.js';
import { corner, elevation, spacing } from '../theme/tokens.js';
import { ArtistHeader, FollowAction, PlainArtist, portraitPage } from './ArtistScreen.js';

const artistTypes = { Person: 'Artista', Group: 'Grupo', Orchestra: 'Orquesta', Choir: 'Coro', Character: 'Personaje', Other: 'Otro' };

function errorMessage(error) {
  if (isBusy(error)) return 'Hay demasiadas consultas ahora mismo. Vuelve a intentarlo en unos segundos.';
  if (error?.status === 404) return 'Esta ficha ya no está disponible.';
  if (error?.name === 'AbortError') return 'La consulta tardó demasiado. Comprueba tu conexión e inténtalo de nuevo.';
  return 'No se pudo cargar. Comprueba tu conexión e inténtalo de nuevo.';
}

/** Loading, offline and error states shared by the three detail pages. */
function QueryState({ query, label }) {
  const { styles } = useFolioTheme();
  if (query.isPaused) return <Text style={styles.intro}>Sin conexión. {label} se cargará al reconectar.</Text>;
  if (query.isPending) return (
    <View style={ui.block}><RowSkeleton count={4} label={`Cargando ${label}`} /></View>
  );
  if (query.isError) return (
    <View style={[styles.emptyState, ui.block]}>
      <Text accessibilityRole="alert" style={styles.trackTitle}>{errorMessage(query.error)}</Text>
      <ActionButton icon="refresh-cw" onPress={() => query.refetch()}>Reintentar</ActionButton>
    </View>
  );
  return null;
}

function Hero({ layout, cover, overline, title, subtitle, onSubtitle, meta }) {
  const { styles, color } = useFolioTheme();
  const wide = layout.wide;
  return (
    <View style={[ui.hero, wide && ui.heroWide]}>
      <View style={[elevation(2, color), ui.cover]}>{cover}</View>
      <View style={[ui.heroCopy, wide && ui.heroCopyWide]}>
        <Text style={styles.overline}>{overline}</Text>
        <Text accessibilityRole="header" selectable style={[styles.title, !wide && ui.centered]}>{title}</Text>
        {subtitle ? onSubtitle ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Ver artista ${subtitle}`} onPress={onSubtitle} hitSlop={6}
            style={({ pressed }) => [ui.link, pressed && styles.pressed]}>
            <Text style={[styles.featureArtist, styles.accent]} numberOfLines={2}>{subtitle}</Text>
            <Feather accessible={false} name="chevron-right" size={16} color={color.accent} />
          </Pressable>
        ) : <Text style={[styles.featureArtist, !wide && ui.centered]}>{subtitle}</Text> : null}
        {meta ? <Text style={[styles.muted, !wide && ui.centered]}>{meta}</Text> : null}
      </View>
    </View>
  );
}

function MusicBrainzLink({ url }) {
  const [failed, setFailed] = useState(false);
  const { styles } = useFolioTheme();
  return (
    <View style={ui.footer}>
      <ActionButton icon="external-link" role="link" onPress={() => Linking.openURL(url).catch(() => setFailed(true))}>Ver la ficha en la web</ActionButton>
      {failed ? <Text style={styles.notice}>No se pudo abrir la ficha.</Text> : null}
    </View>
  );
}

function AudioSource({ recording, nav, localTracks }) {
  const { styles, color } = useFolioTheme();
  const local = localTracks.find(track => isSameRecording(recording, track));
  const source = useQuery({
    queryKey: ['audio-source', recording.mbid, recording.duration, recording.isrcs, recording.artworkUrl],
    enabled: !local,
    queryFn: ({ signal }) => findPlayableSource(recording, undefined, signal),
    staleTime: 30 * 60_000, retry: false,
  });
  const track = local ? withMusicBrainzArtwork(recording, local) : source.data;
  return (
    <View style={[ui.source, { backgroundColor: color.wash }]}>
      <Text style={styles.overline}>Otra copia</Text>
      {!track && source.isPaused ? <Text style={styles.muted}>Sin conexión. Comprueba tus archivos o vuelve a intentarlo al reconectar.</Text>
        : !track && source.isPending ? (
        <View accessible accessibilityLabel="Buscando otra copia" style={ui.loading}>
          <ActivityIndicator color={color.accent} />
          <Text style={styles.muted}>Buscando esta grabación…</Text>
        </View>
      ) : track ? (
        <>
          <Text style={styles.trackTitle}>Disponible para escuchar</Text>
          <Text style={styles.muted}>Es la misma grabación: {track.isrc && recording.isrcs?.length ? 'coincide su ISRC.' : 'coinciden título, artista y duración.'}</Text>
          <View style={ui.sourceActions}>
            <PlayButton label={`Reproducir ${recording.title}`} onPress={() => nav.play(track, [track])} />
            <RoundAction icon="list" label="Añadir a la cola" onPress={() => nav.enqueueAll([track])} />
            <RoundAction icon="more-horizontal" label="Opciones de canción" onPress={() => nav.showTrackOptions(track)} />
          </View>
        </>
      ) : (
        <>
          <Text style={styles.trackTitle}>{source.isError ? 'No se pudo consultar el catálogo' : 'Disponible para escuchar'}</Text>
          <Text style={styles.muted}>
            {source.isError ? 'Comprueba tu conexión e inténtalo de nuevo.'
              : 'No está esa grabación exacta. Ondarco busca la misma canción por título, artista y duración.'}
          </Text>
          {source.isError ? <ActionButton icon="refresh-cw" onPress={() => source.refetch()}>Reintentar</ActionButton>
            : <ActionButton icon="play" strong onPress={() => nav.playMusicBrainz(recording)}>Reproducir</ActionButton>}
        </>
      )}
    </View>
  );
}

// What is not there will not be there a second later, and a full service has already been asked for a good while.
const retry = (count, error) => count < 1 && error?.status !== 404 && !isBusy(error);

function useEntityDetail(entry, key, load, canRemember) {
  const query = useQuery({ queryKey: [key, entry.mbid], retry, queryFn: ({ signal }) => load(entry.mbid, signal) });
  useEffect(() => {
    if (query.data && canRemember) rememberMusicEntities([query.data]).catch(() => {});
  }, [query.data, canRemember]);
  return query;
}

function LibraryButtons({ entry, library, actions, nav }) {
  const selected = library.saved.includes(entry.id);
  return <View style={ui.libraryActions}>
    <ActionButton icon={selected ? 'check' : 'heart'} disabled={!actions.editable} onPress={() => actions.toggleSaved(entry)}>
      {selected ? 'Quitar de favoritos' : 'Añadir a favoritos'}</ActionButton>
    <ActionButton icon="list" disabled={!actions.editable} onPress={() => nav.showDialog('add', { track: entry })}>Añadir a playlist</ActionButton>
  </View>;
}

/** The way back and the page's menu, over a plain header. The way back is the one piece of glass of the other pages. */
function PlainBar({ nav, options }) {
  const native = useNativeGlass();
  const { desk } = useLayout();
  const back = <BackButton onPress={nav.goBack} />;
  return <View style={ui.bar}>{native || desk ? back : <GlassSurface radius={22} style={ui.back}>{back}</GlassSurface>}{options}</View>;
}

function RecordingDetail({ entry, layout, nav, localTracks, library, actions, canRemember }) {
  const [showAlternatives, setShowAlternatives] = useState(false);
  const query = useEntityDetail(entry, 'mb-recording', getRecording, canRemember);
  const recording = { ...entry, ...query.data };
  const size = Math.round(Math.min(layout.wide ? 220 : 240, layout.contentWidth * (layout.wide ? .3 : .6)));
  return (
    <>
      <Hero layout={layout} cover={<Artwork track={recording} size={size} highResolution />} overline="Canción" title={recording.title}
        subtitle={recording.artist} onSubtitle={recording.artistId ? () => nav.openMusicBrainz({
          id: `musicbrainz:artist:${recording.artistId}`, kind: 'mb-artist', mbid: recording.artistId, name: recording.primaryArtist ?? recording.artist,
        }) : undefined}
        meta={[recording.releaseYear, recording.duration ? formatTime(recording.duration) : null, recording.album].filter(Boolean).join(' · ')} />
      <LibraryButtons entry={recording} library={library} actions={actions} nav={nav} />
      <ActionButton icon="play" strong onPress={() => nav.playMusicBrainz(recording)}>Reproducir</ActionButton>
      {showAlternatives ? <AudioSource recording={recording} nav={nav} localTracks={localTracks} />
        : <ActionButton icon="headphones" onPress={() => setShowAlternatives(true)}>Buscar otra copia</ActionButton>}
      <SectionHeader title="Información" />
      <ListGroup>
        <SettingRow key="title" label="Título" value={recording.title} />
        <SettingRow key="artist" label="Artista" value={recording.artist} />
        {recording.duration ? <SettingRow key="length" label="Duración" value={formatTime(recording.duration)} /> : null}
        {recording.releaseDate ? <SettingRow key="date" label="Primera publicación" value={releaseDay(recording.releaseDate)} /> : null}
        {recording.isrc ? <SettingRow key="isrc" label="ISRC" value={recording.isrc} /> : null}
        {recording.genres?.length ? <SettingRow key="genres" label="Géneros" value={recording.genres.join(', ')} /> : null}
      </ListGroup>
      <QueryState query={query} label="la canción" />
      {recording.credits?.length ? <>
        <SectionHeader title="Créditos" />
        <CreditLines credits={recording.credits} />
      </> : null}
      {recording.releases?.length ? <>
        <SectionHeader title="Publicada en" />
        <ListGroup>
          {recording.releases.map(release => (
            <SettingRow key={release.id} icon="disc" label={release.title} value={[release.date?.slice(0, 4), release.country].filter(Boolean).join(' · ')} />
          ))}
        </ListGroup>
      </> : null}
      <MusicBrainzLink url={musicBrainzLinks.recording(entry.mbid)} />
    </>
  );
}

function AlbumDetail({ entry, layout, nav, localTracks, library, actions, canRemember, immersive, frame, bottomInset }) {
  const { styles } = useFolioTheme();
  const query = useEntityDetail(entry, 'mb-release-group', getReleaseGroup, canRemember);
  const album = { ...entry, ...query.data };
  const tracks = useMemo(() => query.data?.tracks ?? entry.tracks ?? [], [query.data, entry.tracks]);
  usePrepareFirst(nav, tracks[0]);
  const [progress, setProgress] = useState(null);
  const [message, setMessage] = useState('');
  const albumSearch = useRef(null);
  useEffect(() => () => albumSearch.current?.abort(), []);
  const known = tracks.filter(track => track.duration > 0);
  const minutes = known.length === tracks.length && tracks.length ? Math.round(known.reduce((sum, track) => sum + track.duration, 0) / 60) : null;
  const size = Math.round(Math.min(layout.wide ? 240 : 260, layout.contentWidth * (layout.wide ? .3 : .64)));

  async function playAll(shuffle) {
    if (!tracks.length || albumSearch.current) return;
    const controller = new AbortController();
    albumSearch.current = controller;
    setMessage('');
    setProgress({ done: 0, total: tracks.length });
    const found = await findPlayableSources(tracks, { localTracks }, controller.signal, (done, total) => {
      if (!controller.signal.aborted) setProgress({ done, total });
    });
    if (controller.signal.aborted) return;
    albumSearch.current = null;
    setProgress(null);
    const playable = found.filter(Boolean);
    if (!playable.length) {
      setMessage('No hay otra copia de ninguna canción de este álbum.');
      return;
    }
    const missing = tracks.filter((track, index) => !found[index]).map(track => `«${track.title}»`);
    setMessage(missing.length ? `Suenan ${playable.length} de las ${tracks.length} canciones. No hay otra copia de ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` y ${missing.length - 6} más` : ''}.` : '');
    if (shuffle) nav.shufflePlay(playable);
    else nav.play(playable[0], playable);
  }

  const kind = album.typeLabel ?? 'Álbum';
  const year = Number.parseInt(album.releaseDate, 10) || null;
  const facts = [year, tracks.length ? `${tracks.length} ${tracks.length === 1 ? 'canción' : 'canciones'}` : null, minutes ? `${minutes} min` : null];
  const openArtist = album.artistId ? () => nav.openMusicBrainz({
    id: `musicbrainz:artist:${album.artistId}`, kind: 'mb-artist', mbid: album.artistId, name: album.artist,
  }) : undefined;
  const songs = useMemo(() => tracks.map(track => track.title), [tracks]);
  const about = { title: album.title, artist: album.artist, year, songs, ready: !query.isPending };
  const saved = library.savedAlbums.some(item => item.id === album.id);
  // Its songs are looked for one by one as they are going to sound; this finds them all before, and says which ones there are not.
  const copies = [
    { icon: 'headset-outline', label: 'Buscar otras copias', hint: 'Las encuentra todas antes de empezar', disabled: !tracks.length || Boolean(progress), onPress: () => playAll(false) },
    { icon: 'shuffle', label: 'Buscarlas y mezclarlas', disabled: !tracks.length || Boolean(progress), onPress: () => playAll(true) },
  ];
  const options = <GlassButton icon="more-horizontal" label={`Opciones de ${album.title}`} onPress={() => nav.showEntryMenu(album, { songs: tracks, more: copies })} />;
  const buttons = (
    <PageActions of="el álbum" tracks={tracks} nav={nav} plain={layout.wide ? 'start' : immersive ? undefined : 'center'} picture={immersive ? undefined : artworkTone(album)}>
      <SmartShuffle tracks={tracks} nav={nav} />
      <PageAction icon={saved ? 'checkmark-circle' : 'add'} label={saved ? 'Quitar álbum de la biblioteca' : 'Guardar álbum'} selected={saved} disabled={!actions.editable}
        onPress={() => actions.toggleAlbum(album)} />
    </PageActions>
  );
  const body = (
    <>
      {progress ? <Text accessibilityLiveRegion="polite" style={[styles.muted, ui.centered]}>Buscando otras copias… {progress.done} de {progress.total}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={[styles.notice, ui.centered]}>{message}</Text> : null}
      <QueryState query={query} label="el álbum" />
      {nav.renderTracks(tracks, tracks, true)}
      {query.isSuccess && !tracks.length ? <Text style={styles.intro}>Aún no está la lista de canciones de este lanzamiento.</Text> : null}
      <MusicBrainzLink url={musicBrainzLinks.releaseGroup(entry.mbid)} />
    </>
  );
  if (immersive) {
    return (
      <CoverPage layout={layout} alive={{ track: album }} onBack={nav.goBack} frame={frame} bottomInset={bottomInset} title={album.title} cover={width => <Artwork track={album} size={width} radius={0} highResolution />}
        heading={<CoverHeading title={album.title} album={about} subtitle={album.artist} onSubtitle={openArtist} meta={[kind, ...facts].filter(Boolean).join(' · ')}>{buttons}</CoverHeading>}
        actions={<TopActions>{options}</TopActions>}>{body}</CoverPage>
    );
  }
  return (
    <>
      <PlainBar nav={nav} options={options} />
      <Hero layout={layout} cover={<Artwork track={album} size={size} highResolution />} overline={kind} title={album.title}
        subtitle={album.artist} onSubtitle={openArtist} meta={facts.filter(Boolean).join(' · ')} />
      <View style={ui.pageActions}>{buttons}</View>
      {body}
    </>
  );
}

/** An artist: edge to edge in the colours of the photograph on phones, with a plain header elsewhere. */
function ArtistDetail({ entry, canRemember, immersive, ...props }) {
  const query = useEntityDetail(entry, 'mb-artist', getArtist, canRemember);
  const links = query.data?.links ?? entry.links;
  const photo = useQuery({
    queryKey: ['mb-artist-image', links?.wikidata], enabled: Boolean(links?.wikidata),
    queryFn: ({ signal }) => getArtistImage(links.wikidata, signal), staleTime: 24 * 60 * 60_000, retry: false,
  });
  const uri = photo.data?.uri;
  return (
    <PictureTheme enabled={Boolean(immersive)} urls={uri ? [uri] : []}>
      <ArtistProfile {...props} artist={{ ...entry, ...query.data, artworkUrl: uri }} query={query} photo={photo.data} canRemember={canRemember} immersive={immersive} />
    </PictureTheme>
  );
}

// How many releases of a part of the discography are shown before asking for the rest.
const releasesShown = 12;

/** The discography by parts: albums, singles, live records and compilations, one at a time. */
function Discography({ releases, size, onOpen, onMenu }) {
  const sections = useMemo(() => discographySections(releases), [releases]);
  const [chosen, setChosen] = useState(null);
  const [all, setAll] = useState(false);
  const section = sections.find(item => item.id === chosen) ?? sections[0];
  if (!section) return null;
  const shown = all ? section.releases : section.releases.slice(0, releasesShown);
  return (
    <>
      {sections.length > 1 ? <View style={ui.parts}>
        {sections.map(item => (
          <Chip key={item.id} label={`${item.title} · ${item.releases.length}`} selected={item.id === section.id}
            onPress={() => { setChosen(item.id); setAll(false); }} />
        ))}
      </View> : null}
      <View style={ui.grid}>
        {shown.map(album => (
          <CoverTile key={album.id} opens tone={() => artworkTone(album)} title={album.title} detail={[album.typeLabel, album.releaseYear].filter(Boolean).join(' · ')} size={size}
            label={`Abrir ${album.title}`} onPress={() => onOpen(album)} onLongPress={() => onMenu(album)} cover={<Artwork track={album} size={size} />} />
        ))}
      </View>
      {shown.length < section.releases.length ? <TextButton onPress={() => setAll(true)}>{`Ver los ${section.releases.length}`}</TextButton> : null}
    </>
  );
}

function ArtistProfile({ artist, query, photo, layout, nav, library, actions, canRemember, immersive, frame, bottomInset }) {
  const { styles } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const [linkFailed, setLinkFailed] = useState(false);
  const discography = useQuery({ queryKey: ['mb-artist-releases', artist.mbid], enabled: query.isSuccess, retry,
    queryFn: ({ signal }) => getArtistReleaseGroups(artist.mbid, signal) });
  const recordings = useQuery({ queryKey: ['mb-artist-recordings', artist.mbid], enabled: discography.isFetched, retry,
    queryFn: ({ signal }) => getArtistRecordings(artist.mbid, signal) });
  const albums = discography.data ?? artist.discography ?? [];
  const songs = recordings.data ?? artist.recordings ?? [];
  useEffect(() => {
    if (!canRemember || !query.data || (!discography.data && !recordings.data)) return;
    rememberMusicEntities([{ ...query.data, ...(discography.data && { discography: discography.data }),
      ...(recordings.data && { recordings: recordings.data }) }]).catch(() => {});
  }, [canRemember, query.data, discography.data, recordings.data]);
  const tile = Math.round(layout.shelfArtSize * .82);
  const years = [artist.begin?.slice(0, 4), artist.ended ? artist.end?.slice(0, 4) ?? '?' : artist.begin ? 'actualidad' : null].filter(Boolean).join('–');
  const open = url => Linking.openURL(url).catch(() => setLinkFailed(true));
  const followed = library.followedArtists.some(item => item.id === artist.id);
  const options = <GlassButton icon="more-horizontal" label={`Opciones de ${artist.name}`} onPress={() => nav.showEntryMenu(artist, { songs })} />;
  const header = <ArtistHeader artist={artist} meta={[artistTypes[artist.type] ?? 'Artista', countryNames[artist.country] ?? artist.area ?? artist.country, years].filter(Boolean).join(' · ')}
    tracks={songs} nav={nav} immersive={immersive}>
    <FollowAction artist={artist} followed={followed} editable={actions.editable} onFollow={() => actions.toggleArtist(artist)} />
  </ArtistHeader>;
  const body = (
    <>
      {artist.genres?.length ? <Text style={styles.muted}>{artist.genres.join(' · ')}</Text> : null}
      <QueryState query={query} label="el artista" />
      {albums.length ? <>
        <SectionHeader title="Discografía" caption={`${albums.length} ${albums.length === 1 ? 'lanzamiento' : 'lanzamientos'}`} />
        <Discography releases={albums} size={tile} onOpen={nav.openMusicBrainz} onMenu={nav.showEntryMenu} />
      </> : discography.isPending && query.isSuccess ? <QueryState query={discography} label="la discografía" /> : null}
      {songs.length ? <>
        <SectionHeader title="Canciones" />
        {nav.renderTracks(songs.slice(0, 12), songs)}
      </> : null}
      {artist.related?.length ? <>
        <SectionHeader title="Artistas relacionados" />
        <ListGroup>
          {artist.related.map(other => (
            <SettingRow key={other.mbid} icon="mic" label={other.name} detail={other.relation} onPress={() => nav.openMusicBrainz(other)} />
          ))}
        </ListGroup>
      </> : null}
      {artist.links?.homepage || artist.links?.wikipedia ? <>
        <SectionHeader title="Enlaces" />
        <ListGroup>
          {artist.links.homepage ? <SettingRow key="web" icon="globe" label="Web oficial" role="link" onPress={() => open(artist.links.homepage)} /> : null}
          {artist.links.wikipedia ? <SettingRow key="wiki" icon="book-open" label="Biografía" role="link" onPress={() => open(artist.links.wikipedia)} /> : null}
        </ListGroup>
      </> : null}
      {linkFailed ? <Text style={styles.notice}>No se pudo abrir el enlace.</Text> : null}
      <MusicBrainzLink url={musicBrainzLinks.artist(artist.mbid)} />
      {photo?.page ? <Pressable accessibilityRole="link" onPress={() => open(photo.page)} hitSlop={6}>
        <Text style={styles.faint}>Autor y licencia de la foto</Text>
      </Pressable> : null}
    </>
  );
  if (immersive) {
    return (
      <ImmersivePage {...portraitPage(artist, layout, width, height)} heading={header}
        onBack={nav.goBack} frame={frame} bottomInset={bottomInset} title={artist.name}
        actions={<TopActions>{options}</TopActions>}>{body}</ImmersivePage>
    );
  }
  return (
    <>
      <PlainBar nav={nav} options={options} />
      <PlainArtist artist={artist} layout={layout}>{header}</PlainArtist>
      {body}
    </>
  );
}

/**
 * Detail pages for MusicBrainz recordings, albums (release groups) and artists. On phones an album or an artist is edge
 * to edge and scrolls by itself; every other page goes inside a scrolling one.
 */
export function MusicBrainzScreen({ entry, layout, nav, localTracks, library, actions, frame, bottomInset }) {
  const cached = useQuery({ queryKey: ['device-music-entity', entry.id], queryFn: () => getMusicEntity(entry.id),
    networkMode: 'always', retry: false, staleTime: 0 });
  const detail = { ...cached.data, ...Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined)) };
  const props = { entry: detail, layout, nav, localTracks, library, actions,
    canRemember: library.preferences.historyEnabled && !isPrivateSession(library) };
  const immersive = useEdgeToEdge(layout);
  if (immersive && entry.kind === 'mb-album') {
    return (
      <PictureTheme enabled {...artworkTone(detail)}>
        <AlbumDetail {...props} immersive frame={frame} bottomInset={bottomInset} />
      </PictureTheme>
    );
  }
  if (immersive && entry.kind === 'mb-artist') return <ArtistDetail {...props} immersive frame={frame} bottomInset={bottomInset} />;
  if (entry.kind === 'mb-artist') return <ArtistDetail {...props} />;
  if (entry.kind === 'mb-album') return <AlbumDetail {...props} />;
  return <><PlainBar nav={nav} /><RecordingDetail {...props} /></>;
}

const ui = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  pageActions: { marginTop: spacing.lg },
  libraryActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginVertical: spacing.md },
  back: { alignSelf: 'flex-start', paddingStart: spacing.sm, paddingEnd: spacing.md },
  hero: { alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  heroWide: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xl },
  cover: { borderRadius: corner.lg },
  heroCopy: { alignItems: 'center', gap: spacing.xs, alignSelf: 'stretch' },
  heroCopyWide: { alignItems: 'flex-start', flex: 1 },
  centered: { textAlign: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  block: { marginTop: spacing.md },
  source: { marginTop: spacing.xl, padding: spacing.lg, borderRadius: corner.xl, borderCurve: 'continuous', gap: spacing.sm },
  sourceActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  footer: { marginTop: spacing.xxl, gap: spacing.sm },
  credit: { marginTop: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, rowGap: spacing.lg },
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
});
