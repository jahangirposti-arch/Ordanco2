import React, { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { showAlert } from './AppAlert.js';
import { useQuery } from '@tanstack/react-query';
import { useFolioTheme } from '../theme/appearance.js';
import { formatTime, musicLicenseUrl } from '../catalog/catalog.js';
import { audiusProvider, getMusicProvider } from '../catalog/musicProvider.js';
import { lookupMusicBrainz, musicBrainzLookupKey } from '../catalog/providers/musicBrainz.js';
import { remoteCatalogId, remoteCatalogName } from '../catalog/remoteCatalog.js';
import { ActionButton, Stat } from './Controls.js';
import { TextSkeleton } from './Skeletons.js';

const numberFormat = new Intl.NumberFormat('es');
const openLicenseUrl = 'https://openaudiofoundation.org/open-music-license.pdf';

function Metadata({ entries }) {
  const { color, styles } = useFolioTheme();
  return (
    <View>
      {entries.filter(([, value]) => value != null && value !== '').map(([label, value]) => (
        <View key={label} style={[ui.metadataRow, { borderColor: color.line }]}>
          <Text style={styles.muted}>{label}</Text>
          <Text selectable style={styles.trackTitle}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function TrackInfo({ track, playbackFormat }) {
  const { color, styles } = useFolioTheme();
  const provider = getMusicProvider(track);
  const isAudius = provider === audiusProvider;
  const detail = useQuery({
    queryKey: ['track-info', track?.id],
    enabled: isAudius,
    queryFn: ({ signal }) => audiusProvider.getTrack(track.id, signal, { fresh: true }),
  });
  const entry = detail.data ?? track;
  const musicBrainz = entry?.providerId === 'musicbrainz';
  const lookupKey = musicBrainz || (isAudius && detail.isPending) ? null : musicBrainzLookupKey(entry);
  const identity = useQuery({
    queryKey: ['musicbrainz-recording', lookupKey], enabled: Boolean(lookupKey),
    queryFn: ({ signal }) => lookupMusicBrainz(entry, signal),
    staleTime: 24 * 60 * 60_000, retry: false, refetchOnWindowFocus: false,
  });
  const [linkFailed, setLinkFailed] = useState(false);
  if (!track) return null;
  const brainz = identity.data;
  const recordingId = brainz?.musicBrainzId ?? entry.musicBrainzId ?? (musicBrainz ? entry.mbid : null);
  const recordingUrl = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(recordingId ?? '')
    ? 'https://musicbrainz.org/recording/' + recordingId : undefined;
  const format = provider?.capabilities.streamFormat;
  const localFormat = provider?.capabilities.localPlayback && (entry.filename?.split('.').at(-1)?.toUpperCase() || 'Archivo original');
  const formatLabel = playbackFormat ? playbackFormat.label + (playbackFormat.lossless ? ' · Sin pérdida' : '')
    : entry.streamFormatLabel ?? (format ? `${format.codec} · hasta ${format.maxBitrateKbps} kbps` : localFormat || undefined);
  const availability = detail.data === null ? 'No disponible para reproducción pública'
    : entry.availability === 'public' ? 'Reproducción pública' : undefined;
  if (entry.kind === 'station') {
    return (
      <>
        <Text accessibilityRole="header" style={styles.section}>Información de la emisora</Text>
        <Metadata entries={[
          ['Emisora', entry.title],
          ['País', entry.country],
          ['Idioma', entry.language],
          ['Géneros', entry.tags?.join(', ')],
          ['Emisión', 'En directo'],
          ['Formato', playbackFormat?.label ?? entry.streamFormatLabel],
          ['Directorio', 'Radio Browser'],
        ]} />
        <Text style={styles.intro}>La emisora transmite bajo su propia licencia de emisión. Ondarco solo reproduce su señal pública.</Text>
      </>
    );
  }
  return (
    <>
      <Text accessibilityRole="header" style={styles.section}>Información de la canción</Text>
      <Metadata entries={[
        ['Título', entry.title],
        ['Artista', entry.artist],
        ['Colaboraciones', entry.contributors?.join(', ')],
        ['Álbum', entry.album],
        ['Año de lanzamiento', entry.releaseYear ?? entry.year],
        ['Género', entry.genre ?? entry.genres?.join(', ')],
        ['Duración', entry.duration > 0 ? formatTime(entry.duration) : undefined],
        ['Fuente', musicBrainz ? 'Catálogo' : provider?.name],
        ['Disponibilidad', availability],
        ['Formato', formatLabel],
        ['Identificador de Audius', isAudius ? entry.externalId || track.id.replace(/^audius:/, '') : undefined],
        ['ISRC', entry.isrc ?? brainz?.isrc],
        ['Primera publicación según MusicBrainz', brainz?.firstReleaseYear],
        ['Licencia declarada', entry.license],
        ['Derechos de autor', entry.copyright],
        ['Derechos de la grabación', entry.recordingCopyright],
      ]} />
      {isAudius && detail.isPaused ? (
        <Text accessibilityLiveRegion="polite" style={styles.intro}>Audius se consultará al reconectar.</Text>
      ) : isAudius && detail.isPending ? (
        <View accessible accessibilityLabel="Comprobando información en Audius" accessibilityState={{ busy: true }} style={ui.loading}>
          <ActivityIndicator color={color.accent} />
          <Text style={styles.muted}>Comprobando información en Audius…</Text>
        </View>
      ) : null}
      {detail.isError ? (
        <View style={ui.confirmation}>
          <Text style={styles.muted}>No se pudo actualizar la información de Audius.</Text>
          <ActionButton onPress={() => detail.refetch()}>Reintentar</ActionButton>
        </View>
      ) : null}
      {lookupKey && identity.isFetching ? (
        <Text accessibilityLiveRegion="polite" style={styles.intro}>Consultando MusicBrainz…</Text>
      ) : null}
      {lookupKey && identity.isPaused ? (
        <Text accessibilityLiveRegion="polite" style={styles.intro}>Los créditos se consultarán al reconectar.</Text>
      ) : null}
      {identity.isError ? (
        <View style={ui.confirmation}>
          <Text style={styles.muted}>No se pudieron comprobar los créditos en MusicBrainz.</Text>
          <ActionButton onPress={() => identity.refetch()}>Reintentar MusicBrainz</ActionButton>
        </View>
      ) : null}
      {recordingUrl ? (
        <View style={styles.spaceAbove}>
          <ActionButton icon="external-link" role="link" onPress={() => {
            setLinkFailed(false);
            Linking.openURL(recordingUrl).catch(() => setLinkFailed(true));
          }}>Ver grabación en MusicBrainz</ActionButton>
          {linkFailed ? <Text accessibilityLiveRegion="polite" style={styles.notice}>No se pudo abrir MusicBrainz.</Text> : null}
        </View>
      ) : null}
    </>
  );
}

function openCredit(url) {
  Linking.openURL(url).catch(() => showAlert('No se pudo abrir el enlace de créditos'));
}

export function RecordingCredits({ track, playbackFormat }) {
  const { styles } = useFolioTheme();
  return (
    <>
      <TrackInfo track={track} playbackFormat={playbackFormat} />
      {track.audiusUrl ? (
        <View style={[styles.creditLinks, styles.spaceAbove]}>
          <ActionButton icon="external-link" role="link" onPress={() => openCredit(track.audiusUrl)}>Ver en Audius</ActionButton>
          <ActionButton icon="external-link" role="link" onPress={() => openCredit(openLicenseUrl)}>Open Music License</ActionButton>
        </View>
      ) : null}
      {track.kind === 'station' && track.homepage ? (
        <View style={[styles.creditLinks, styles.spaceAbove]}>
          <ActionButton icon="external-link" role="link" onPress={() => openCredit(track.homepage)}>Web de la emisora</ActionButton>
        </View>
      ) : track.creditUrl ? (
        <View style={[styles.creditLinks, styles.spaceAbove]}>
          <ActionButton icon="external-link" role="link" onPress={() => openCredit(track.creditUrl)}>
            {remoteCatalogId(track.id) ? remoteCatalogName(track.id) : 'Incompetech'}
          </ActionButton>
          <ActionButton icon="external-link" role="link" onPress={() => openCredit(track.licenseUrl ?? musicLicenseUrl)}>
            {'Licencia ' + (track.license ?? 'CC BY 4.0')}
          </ActionButton>
        </View>
      ) : null}
    </>
  );
}

export function ArtistBio({ artist }) {
  if (!artist) return null;
  return <ArtistDetails key={artist.id} artist={artist} />;
}

function ArtistDetails({ artist }) {
  const { styles } = useFolioTheme();
  const [failedUrl, setFailedUrl] = useState('');
  const needsDetails = /^[a-z0-9]{1,64}$/i.test(artist.id) && !artist.bio
    && (!Number.isFinite(artist.followerCount) || !Number.isFinite(artist.trackCount));
  const details = useQuery({
    queryKey: ['artist-info', artist.id],
    enabled: needsDetails,
    queryFn: ({ signal }) => audiusProvider.getArtist(artist.id, signal),
  });
  const entry = details.data ?? artist;
  const url = typeof entry.audiusUrl === 'string' && /^https:\/\/audius\.co\/[^/\\\s?#]+\/?$/.test(entry.audiusUrl)
    ? entry.audiusUrl : undefined;
  const counters = [
    ['Seguidores', entry.followerCount], ['Canciones', entry.trackCount],
  ].filter(([, value]) => Number.isFinite(value) && value >= 0);
  const paused = needsDetails && details.isPaused;
  const pending = needsDetails && details.isPending && !paused;
  if (!entry.bio && !counters.length && !url && !pending && !paused && !details.isError) {
    return <Text style={styles.intro}>Audius aún no ofrece más información sobre este artista.</Text>;
  }

  return (
    <>
      <Text accessibilityRole="header" style={styles.section}>Sobre el artista</Text>
      {entry.bio ? <Text selectable style={styles.intro}>{entry.bio}</Text> : null}
      {paused ? <Text accessibilityLiveRegion="polite" style={styles.intro}>La información se consultará al reconectar.</Text> : null}
      {pending ? (
        <TextSkeleton lines={4} label="Cargando información del artista" />
      ) : null}
      {details.isError ? (
        <View style={ui.confirmation}>
          <Text style={styles.muted}>No se pudo cargar la información del artista.</Text>
          <ActionButton onPress={() => details.refetch()}>Reintentar</ActionButton>
        </View>
      ) : null}
      {counters.length ? (
        <View style={ui.summary}>
          {counters.map(([label, value]) => <Stat key={label} label={label} value={numberFormat.format(value)} />)}
        </View>
      ) : null}
      {url ? (
        <ActionButton icon="external-link" role="link" onPress={() => {
          setFailedUrl('');
          Linking.openURL(url).catch(() => setFailedUrl(url));
        }}>Perfil en Audius</ActionButton>
      ) : null}
      {url && failedUrl === url ? <Text accessibilityLiveRegion="polite" style={styles.notice}>No se pudo abrir el perfil en Audius.</Text> : null}
    </>
  );
}

const ui = StyleSheet.create({
  summary: { flexDirection: 'row', flexWrap: 'wrap', padding: 14, gap: 14, borderRadius: 14, borderCurve: 'continuous' },
  confirmation: { gap: 10, padding: 14, marginTop: 12, borderRadius: 14, borderCurve: 'continuous' },
  metadataRow: { paddingVertical: 8, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
});
