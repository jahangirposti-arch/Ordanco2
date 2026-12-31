import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useChromeScroll } from '../app/chrome.js';
import { CatalogResults } from '../catalog/CatalogResults.js';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { audienceText } from '../catalog/unbranded.js';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { artistProfileQuery } from '../components/ArtistAvatar.js';
import { AmbientLight } from '../components/AmbientLight.js';
import { ArtistName } from '../components/ArtistName.js';
import { CreatorAvatar } from '../components/Artwork.js';
import { BackButton, GlassButton, TextTabs } from '../components/Controls.js';
import { ImmersivePage, PictureTheme, TopActions, shadow, useEdgeToEdge } from '../components/ImmersivePage.js';
import { ArtistBio } from '../components/MusicDetails.js';
import { PageAction, PageActions } from '../components/PageActions.js';
import { artistCatalog } from '../library/listeningStats.js';
import { useFolioTheme } from '../theme/context.js';
import { sheetPicture } from '../theme/layout.js';
import { useLayout } from '../theme/useLayout.js';
import { elevation, fonts, spacing } from '../theme/tokens.js';
import { artistListening, listeningLine, portraitUrls } from './artistPage.js';

const artistSections = [
  { id: 'creator', label: 'Popular' },
  { id: 'artistAlbums', label: 'Discografía' },
  { id: 'related', label: 'Similares' },
  { id: 'about', label: 'Información' },
];
const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });

function count(value, singular, plural) {
  return `${value} ${value === 1 ? singular : plural}`;
}

/** What is known of the artist: the entry that opened the page (perhaps only a name), completed by its own profile. */
function useArtist(entry) {
  const providerId = artistCatalog(entry);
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
  const start = () => {
    setState('loading');
    youtubeMusicProvider.artistRadio(artist.id).then(songs => {
      if (songs.length) nav.play(songs[0], songs);
      setState(songs.length ? 'idle' : 'failed');
    }).catch(() => setState('failed'));
  };
  return <PageAction icon={state === 'failed' ? 'alert-circle-outline' : 'radio-outline'} disabled={state === 'loading'} onPress={start}
    label={state === 'failed' ? `No se pudo cargar la radio de ${artist.name}. Reintentar` : `Radio de ${artist.name}`} />;
}

export function FollowAction({ artist, followed, editable, onFollow }) {
  return <PageAction icon={followed ? 'checkmark' : 'person-add-outline'} label={followed ? `Dejar de seguir a ${artist.name}` : `Seguir a ${artist.name}`}
    selected={followed} disabled={!editable} onPress={onFollow} />;
}

// How much wider than tall the picture of an artist is in the window of a computer.
const lying = 1.7;

/** The picture of an artist's page (ImmersivePage) and how large it is: less so when it is only an initial. In the window of a computer it is a wide one. */
export function portraitPage(artist, layout, width, height) {
  const pictured = Boolean(artist.artworkUrl);
  const tall = layout.lying ? sheetPicture(layout, height) : Math.round(pictured ? Math.min(width * 1.42, height * .68) : Math.min(width * 1.1, height * .56));
  const wide = layout.lying ? Math.min(layout.sheetWidth, Math.round(tall * (pictured ? lying : 1.1))) : width;
  return { layout, picture: <Portrait key={artist.id} artist={artist} lies={layout.lying} initial={Math.round(wide * (layout.lying ? .5 : .44))} />, pictureHeight: tall, pictureWidth: wide };
}

/** The artist's own picture, drawn whole at the top; a large `initial` when there is none. */
export function Portrait({ artist, lies, initial }) {
  const { reduceMotion } = useFolioTheme();
  const urls = useMemo(() => portraitUrls(artist, lies), [artist, lies]);
  const [failed, setFailed] = useState(0);
  const uri = urls[failed];
  return uri ? <Image key={uri} accessible={false} source={{ uri }} contentFit="cover" contentPosition={lies ? { top: '22%', left: '50%' } : 'top'} cachePolicy="memory-disk" priority="high"
    transition={reduceMotion ? 0 : 260} onError={() => setFailed(current => (current === failed ? current + 1 : current))} style={StyleSheet.absoluteFill} />
    : <View style={ui.portraitEmpty}><CreatorAvatar creator={{ ...artist, artworkUrl: undefined, artworkUrls: [] }} size={initial} /></View>;
}

/**
 * The name, what is known of the artist, the listener's own figures and the buttons (`children`, besides the ones that play):
 * over the foot of the picture on phones, beside it on a computer, and in a PlainArtist elsewhere.
 */
export function ArtistHeader({ artist, meta, listening, tracks, nav, immersive, children }) {
  const { color, styles } = useFolioTheme();
  // Where the page is not in the colours of the picture, the name still is.
  const picture = useMemo(() => ({ urls: [artist.thumbnailUrl ?? artist.artworkUrl].filter(Boolean) }), [artist.artworkUrl, artist.thumbnailUrl]);
  const { lying, desk, contentWidth, sheetWidth } = useLayout();
  return (
    <>
      <ArtistName name={artist.name} width={immersive && lying ? sheetWidth * .55 : contentWidth} large={immersive && lying && desk} picture={immersive ? undefined : picture}
        plain={[ui.name, immersive && lying && desk && ui.tableName]} shade={immersive ? shadow : null}>
        {artist.verified ? <Feather accessibilityLabel="Verificado" name="check-circle" size={20} color={color.accent} /> : null}
      </ArtistName>
      {meta || listening ? <View style={ui.facts}>
        {meta ? <Text style={[styles.buttonText, ui.fact, { color: color.soft }, immersive && shadow]}>{meta}</Text> : null}
        {listening ? <Text style={[styles.buttonText, ui.fact, { color: color.accent }, immersive && shadow]}>{listeningLine(listening)}</Text> : null}
      </View> : null}
      <PageActions of={`canciones de ${artist.name}`} tracks={tracks} nav={nav} plain={immersive && !lying ? undefined : 'start'} picture={immersive ? undefined : picture}>{children}</PageActions>
    </>
  );
}

/** Where the page is not edge to edge, the picture is a round one: beside the header, or over it where there is no room. */
export function PlainArtist({ artist, layout, children }) {
  const { color, styles } = useFolioTheme();
  const beside = layout.contentWidth >= 520;
  const size = Math.round(Math.min(200, layout.contentWidth * (beside ? .28 : .36)));
  return (
    <View style={[ui.plain, beside && ui.plainBeside]}>
      <View style={[elevation(2, color), { borderRadius: size / 2 }]}><CreatorAvatar creator={artist} size={size} /></View>
      <View style={[ui.plainCopy, beside ? styles.grow : ui.plainUnder]}>{children}</View>
    </View>
  );
}

function ArtistPage({ artist, layout, nav, actions, library, summary, section, onSection, frame, bottomInset, immersive }) {
  const { styles } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const scrollProps = useChromeScroll();
  const { providerId } = artist;
  const device = providerId === 'local';
  const sections = providerId === 'audius' ? artistSections
    : providerId === 'youtube' || providerId === 'deezer' ? artistSections.filter(item => item.id !== 'about' || artist.bio) : null;
  const popular = useCatalogResults({ providerId, mode: 'creator', entityId: artist.id, enabled: !device });
  const tracks = device ? artist.tracks : popular.entries;
  const current = sections?.some(item => item.id === section) ? section : 'creator';
  const meta = [
    Number.isFinite(artist.followerCount) ? `${compact.format(artist.followerCount)} seguidores` : audienceText(artist.subscribers),
    Number.isFinite(artist.trackCount) ? count(artist.trackCount, 'canción', 'canciones') : device ? count(tracks.length, 'canción', 'canciones') : null,
  ].filter(Boolean).join(' · ');
  const listening = artistListening(summary, artist);
  const options = <GlassButton icon="more-horizontal" label={`Opciones de ${artist.name}`} onPress={() => nav.showEntryMenu(artist, { songs: tracks })} />;
  const header = (
    <ArtistHeader artist={artist} meta={meta} listening={listening} tracks={tracks} nav={nav} immersive={immersive}>
      {providerId === 'youtube' ? <ArtistRadio artist={artist} nav={nav} /> : null}
      {/* An artist of the reserve is not followed: the main catalogue will have its own page of them. */}
      {device || providerId === 'deezer' ? null : <FollowAction artist={artist} followed={library.followedArtists.some(item => item.id === artist.id)} editable={actions.editable}
        onFollow={() => actions.toggleArtist(artist)} />}
    </ArtistHeader>
  );
  const body = (
    <>
      {sections ? <View style={ui.sections}><TextTabs items={sections} value={current} onChange={onSection} label="Secciones del artista" /></View> : null}
      {device ? nav.renderTracks(tracks, tracks)
        : current === 'about' ? <ArtistBio artist={artist} />
          : <CatalogResults providerId={providerId} mode={current} entityId={artist.id} layout={layout} hideHeading numbered={current === 'creator' && 'rank'} renderTracks={nav.renderTracks}
            onPlay={nav.play} onOpenCollection={nav.openCollection} onOpenCreator={nav.openCreator} onLongPress={nav.showEntryMenu} />}
    </>
  );

  if (!immersive) {
    return (
      <ScrollView {...scrollProps} style={styles.grow} contentContainerStyle={[styles.content, frame, { paddingBottom: 32 + bottomInset }]}
        scrollIndicatorInsets={{ bottom: bottomInset }}>
        {layout.desk ? <AmbientLight track={artist} layout={layout} /> : null}
        <View style={ui.plainBar}><BackButton onPress={nav.goBack} />{options}</View>
        <PlainArtist artist={artist} layout={layout}>{header}</PlainArtist>
        {body}
      </ScrollView>
    );
  }
  return (
    <ImmersivePage {...portraitPage(artist, layout, width, height)} heading={header} actions={<TopActions>{options}</TopActions>}
      onBack={nav.goBack} frame={frame} bottomInset={bottomInset} title={artist.name}>{body}</ImmersivePage>
  );
}

/** An artist: edge to edge in the colours of the portrait on phones and computers, with a plain header elsewhere. */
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
  name: { flexShrink: 1, fontFamily: fonts.display, fontSize: 46, lineHeight: 54, letterSpacing: -.8 },
  tableName: { fontSize: 64, lineHeight: 72, letterSpacing: -1.4 },
  facts: { gap: spacing.xs, marginTop: -spacing.sm },
  fact: { fontSize: 15, lineHeight: 20 },
  sections: { marginTop: spacing.md, marginBottom: spacing.xs },
  plainBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  plain: { alignItems: 'flex-start', gap: spacing.lg, marginTop: spacing.md },
  plainBeside: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxl },
  plainCopy: { gap: spacing.md },
  plainUnder: { alignSelf: 'stretch' },
});
