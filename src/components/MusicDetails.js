import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useFolioTheme } from '../theme/appearance.js';
import { audiusProvider } from '../catalog/musicProvider.js';
import { ActionButton, Stat } from './Controls.js';
import { TextSkeleton } from './Skeletons.js';

const numberFormat = new Intl.NumberFormat('es');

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
    return <Text style={styles.intro}>Aún no hay más información sobre este artista.</Text>;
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
        }}>Perfil en la web</ActionButton>
      ) : null}
      {url && failedUrl === url ? <Text accessibilityLiveRegion="polite" style={styles.notice}>No se pudo abrir el perfil.</Text> : null}
    </>
  );
}

const ui = StyleSheet.create({
  summary: { flexDirection: 'row', flexWrap: 'wrap', padding: 14, gap: 14, borderRadius: 14, borderCurve: 'continuous' },
  confirmation: { gap: 10, padding: 14, marginTop: 12, borderRadius: 14, borderCurve: 'continuous' },
});
