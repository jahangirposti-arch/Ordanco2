import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useChromeScroll } from '../app/chrome.js';
import { CatalogResults } from '../catalog/CatalogResults.js';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { artistProfileQuery } from '../components/ArtistAvatar.js';
import { CreatorAvatar } from '../components/Artwork.js';
import { BackButton, GlassButton, SegmentedControl } from '../components/Controls.js';
import { ImmersivePage, PictureTheme, TopActions, shadow, useEdgeToEdge, usePane } from '../components/ImmersivePage.js';
import { ArtistBio } from '../components/MusicDetails.js';
import { PageAction, PageActions } from '../components/PageActions.js';
import { GlassGroup, GlassSurface } from '../theme/appearance.js';
import { useFolioTheme } from '../theme/context.js';
import { corner, elevation, fonts, spacing } from '../theme/tokens.js';
import { artistListening, portraitUrls } from './artistPage.js';

const artistSections = [
  { id: 'creator', label: 'Popular' },
  { id: 'artistAlbums', label: 'Discografía' },
  { id: 'related', label: 'Similares' },
  { id: 'about', label: 'Información' },
];
const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('es');

function count(value, singular, plural) {
  return `${value} ${value === 1 ? singular : plural}`;
}

/** What is known of the artist: the entry that opened the page (perhaps only a name), completed by its own profile. */
function useArtist(entry) {
  const providerId = entry.providerId ?? 'audius';
  const details = useQuery(artistProfileQuery({ id: entry.id, providerId }));
  return useMemo(() => {
    // The profile wins: a song's credit can join several names, and a followed artist keeps the picture of that day.
    const profile = Object.fromEntries(Object.entries(details.data ?? {}).filter(([, value]) => value !== undefined && value !== null));
    return { ...entry, ...profile, id: entry.id, providerId };
  }, [details.data, entry, providerId]);
}

/** "Radio del artista": YouTube Music's radio of the artist, as on Spotify. */
function ArtistRadio({ artist, nav }) {
  const [state, setState] = useState('idle');
  const start = async () => {
    setState('loading');
    try {
      const songs = await youtubeMusicProvider.artistRadio(artist.id);
      if (!songs.length) throw new Error('empty');
      nav.play(songs[0], songs);
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return <PageAction icon={state === 'failed' ? 'alert-circle-outline' : 'radio-outline'} disabled={state === 'loading'} onPress={start}
    label={state === 'failed' ? `No se pudo cargar la radio de ${artist.name}. Reintentar` : `Radio de ${artist.name}`} />;
}

export function FollowAction({ artist, followed, editable, onFollow }) {
  return <PageAction icon={followed ? 'checkmark-circle' : 'person-add-outline'} label={followed ? `Dejar de seguir a ${artist.name}` : `Seguir a ${artist.name}`}
    selected={followed} disabled={!editable} onPress={onFollow} />;
}

/** One figure of the listener with this artist. */
function Figure({ label, value }) {
  const { color, styles } = useFolioTheme();
  const pane = usePane();
  return (
    <GlassSurface radius={corner.lg} tintColor={pane} style={ui.figure}>
      <View accessible accessibilityLabel={`${label}: ${value}`}>
        <Text style={[styles.kicker, { color: color.soft }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
        <Text style={[styles.statValue, ui.figureValue]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      </View>
    </GlassSurface>
  );
}

/** How tall the picture of an artist is: less so when it is only an initial. */
export function portraitSize(pictured, width, height) {
  return Math.round(pictured ? Math.min(width * 1.42, height * .68) : Math.min(width * 1.1, height * .56));
}

/** The artist's own picture, drawn whole at the top; a large initial when there is none. */
export function Portrait({ artist }) {
  const { reduceMotion } = useFolioTheme();
  const { width } = useWindowDimensions();
  const urls = useMemo(() => portraitUrls(artist), [artist]);
  const [failed, setFailed] = useState(0);
  const uri = urls[failed];
  return uri ? <Image key={uri} accessible={false} source={{ uri }} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" priority="high"
    transition={reduceMotion ? 0 : 260} onError={() => setFailed(current => (current === failed ? current + 1 : current))} style={StyleSheet.absoluteFill} />
    : <View style={ui.portraitEmpty}><CreatorAvatar creator={{ ...artist, artworkUrl: undefined, artworkUrls: [] }} size={Math.round(width * .44)} /></View>;
}

/** The name, figures and buttons (`children`, besides the ones that play) over the foot of the picture on phones; a plain header elsewhere. */
export function ArtistHeader({ artist, meta, listening, tracks, nav, immersive, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <>
      <View style={ui.nameRow}>
        <Text accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.6} maxFontSizeMultiplier={1.3}
          style={[ui.name, { color: color.ink }, immersive && shadow]}>{artist.name}</Text>
        {artist.verified ? <Feather accessibilityLabel="Verificado" name="check-circle" size={20} color={color.accent} /> : null}
      </View>
      {meta ? <Text style={[styles.buttonText, ui.meta, immersive && shadow]}>{meta}</Text> : null}
      {listening ? <GlassGroup spacing={spacing.sm} style={ui.row}>
        <Figure label="Puesto" value={'#' + listening.rank} />
        <Figure label="Escuchas" value={whole.format(listening.plays)} />
        <Figure label={listening.hours ? 'Horas' : 'Minutos'} value={listening.hours || listening.minutes ? whole.format(listening.hours || listening.minutes) : '< 1'} />
      </GlassGroup> : null}
      <PageActions of={`canciones de ${artist.name}`} tracks={tracks} nav={nav} plain={immersive ? undefined : 'center'}>{children}</PageActions>
    </>
  );
}

function ArtistPage({ artist, layout, nav, actions, library, summary, section, onSection, frame, bottomInset, immersive }) {
  const { color, styles } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const scrollProps = useChromeScroll();
  const { providerId } = artist;
  const device = providerId === 'local';
  const sections = providerId === 'audius' ? artistSections
    : providerId === 'youtube' ? artistSections.filter(item => item.id !== 'about' || artist.bio) : null;
  const popular = useCatalogResults({ providerId, mode: 'creator', entityId: artist.id, enabled: !device });
  const tracks = device ? artist.tracks : popular.entries;
  const current = sections?.some(item => item.id === section) ? section : 'creator';
  const meta = [
    Number.isFinite(artist.followerCount) ? `${compact.format(artist.followerCount)} seguidores` : artist.subscribers,
    Number.isFinite(artist.trackCount) ? count(artist.trackCount, 'canción', 'canciones') : device ? count(tracks.length, 'canción', 'canciones') : null,
  ].filter(Boolean).join(' · ');
  const listening = artistListening(summary, artist);
  const portraitHeight = portraitSize(Boolean(artist.artworkUrl), width, height);
  const options = <GlassButton icon="more-horizontal" label={`Más opciones de ${artist.name}`} onPress={() => nav.showEntryMenu(artist, { page: true, songs: tracks })} />;
  const header = (
    <ArtistHeader artist={artist} meta={meta} listening={listening} tracks={tracks} nav={nav} immersive={immersive}>
      {providerId === 'youtube' ? <ArtistRadio artist={artist} nav={nav} /> : null}
      {device ? null : <FollowAction artist={artist} followed={library.followedArtists.some(item => item.id === artist.id)} editable={actions.editable}
        onFollow={() => actions.toggleArtist(artist)} />}
    </ArtistHeader>
  );
  const body = (
    <>
      {sections ? <View style={ui.sections}>
        <SegmentedControl items={sections} value={current} onChange={onSection} label="Secciones del artista" />
      </View> : null}
      {device ? nav.renderTracks(tracks, tracks)
        : current === 'about' ? <ArtistBio artist={artist} />
          : <CatalogResults providerId={providerId} mode={current} entityId={artist.id} layout={layout} renderTracks={nav.renderTracks}
            onPlay={nav.play} onOpenCollection={nav.openCollection} onOpenCreator={nav.openCreator} onLongPress={nav.showEntryMenu} />}
    </>
  );

  if (!immersive) {
    return (
      <ScrollView {...scrollProps} style={styles.grow} contentContainerStyle={[styles.content, frame, { paddingBottom: 32 + bottomInset }]}
        scrollIndicatorInsets={{ bottom: bottomInset }}>
        <View style={ui.plainBar}><BackButton onPress={nav.goBack} />{options}</View>
        <View style={ui.plainHeader}>
          <View style={[elevation(2, color), ui.plainAvatar]}><CreatorAvatar creator={artist} size={Math.round(Math.min(200, layout.contentWidth * .4))} /></View>
          {header}
        </View>
        {body}
      </ScrollView>
    );
  }
  return (
    <ImmersivePage picture={<Portrait key={artist.id} artist={artist} />} pictureHeight={portraitHeight} heading={header} actions={<TopActions>{options}</TopActions>}
      onBack={nav.goBack} frame={frame} bottomInset={bottomInset} title={artist.name}>{body}</ImmersivePage>
  );
}

/** An artist: edge to edge in the colours of the portrait on phones, with a plain header elsewhere. */
export function ArtistScreen({ entry, ...props }) {
  const artist = useArtist(entry);
  const immersive = useEdgeToEdge(props.layout);
  const url = artist.thumbnailUrl ?? artist.artworkUrl;
  return (
    <PictureTheme enabled={immersive} urls={url ? [url] : []}>
      <ArtistPage {...props} artist={artist} immersive={immersive} />
    </PictureTheme>
  );
}

const ui = StyleSheet.create({
  portraitEmpty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  name: { flexShrink: 1, fontFamily: fonts.display, fontSize: 56, lineHeight: 68, letterSpacing: -1, textAlign: 'center' },
  meta: { textAlign: 'center', marginTop: -spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignSelf: 'stretch' },
  figure: { flex: 1, minWidth: 0, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  figureValue: { fontSize: 20, lineHeight: 26 },
  sections: { marginTop: spacing.xl },
  plainBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  plainHeader: { alignItems: 'center', gap: spacing.md, maxWidth: 520, width: '100%', alignSelf: 'center', marginTop: spacing.md },
  plainAvatar: { borderRadius: 200 },
});
