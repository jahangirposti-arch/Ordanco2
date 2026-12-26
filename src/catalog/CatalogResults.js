import React from 'react';
import { Text, View } from 'react-native';
import { Columns } from '../components/Columns.js';
import { ActionButton, Filters, IconButton, SectionHeader, TextButton } from '../components/Controls.js';
import { CoverShelf } from '../components/CoverShelf.js';
import { CollectionRow, CreatorRow } from '../components/MusicRows.js';
import { PulseSkeleton } from '../components/motion.js';
import { RowSkeleton } from '../components/Skeletons.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useCatalogResults } from './useCatalogResults.js';
import { audiusGenres } from './providers/audius.js';

const genres = [{ id: '', label: 'Todos' }, ...audiusGenres];
const headings = {
  genre: 'Tendencias', artistAlbums: 'Lanzamientos', related: 'Artistas relacionados',
  releases: 'Novedades', songs: 'Canciones', artists: 'Artistas y grupos',
  creator: 'Canciones populares', albums: 'Álbumes', playlists: 'Playlists', collection: 'Canciones',
};

export function GenreFilters({ value, onChange }) {
  return <Filters items={genres} value={value} onChange={onChange} />;
}

export function CatalogResults({
  providerId = 'audius', query = '', mode = 'songs', entityId, layout, renderTracks, onPlay,
  onOpenCreator, onOpenCollection, heading, shelf = false, numbered = false, hideHeading = false, onMore, onLongPress,
}) {
  const { color, styles } = useFolioTheme();
  const { request, entries } = useCatalogResults({ providerId, query, mode, entityId });
  const artists = mode === 'artists' || mode === 'related';
  const collections = ['albums', 'playlists', 'artistAlbums'].includes(mode);
  const artShelf = shelf || mode === 'releases';
  const refreshable = mode === 'releases';
  const title = heading ?? headings[mode];
  const empty = query ? 'No hay coincidencias. Prueba con otro término.' : 'No hay resultados disponibles en este momento.';

  // On a computer they share the width of the page. The songs of an album stay one under the other: they have an order.
  const spread = rows => (layout && mode !== 'collection' ? <Columns layout={layout}>{rows}</Columns> : rows);

  // The optional shelf fits between other content without an empty section when unavailable.
  if (shelf && !entries.length) return null;

  return (
    <>
      {refreshable ? (
        <View style={[styles.sectionRow, styles.sectionHeader]}>
          <Text accessibilityRole="header" style={[styles.section, styles.sectionLabel, styles.grow]}>{title}</Text>
          {onMore ? <TextButton onPress={onMore} label={`Ver todo: ${title}`}>Ver todo</TextButton>
            : request.isError ? null : <IconButton icon="refresh-cw" iconSize={18} label="Actualizar novedades" tint={color.soft}
              disabled={request.isFetching || request.isPaused} onPress={() => request.refetch()} />}
        </View>
      ) : hideHeading ? null : <SectionHeader title={title} />}
      {artShelf && entries.length ? <CoverShelf entries={entries} size={layout.shelfArtSize} playable={!collections} onLongPress={onLongPress}
        detail={providerId === 'radio' ? entry => [entry.genre, entry.streamFormatLabel].filter(Boolean).join(' · ') || 'En directo' : undefined}
        onSelect={collections ? onOpenCollection : entry => onPlay(entry, entries)} /> : null}
      {artists ? spread(entries.map(entry => <CreatorRow key={entry.id} creator={entry} onPress={() => onOpenCreator(entry)}
        onLongPress={onLongPress && (() => onLongPress(entry))} />)) : null}
      {collections && !artShelf ? spread(entries.map(entry => <CollectionRow key={entry.id} collection={entry} onPress={() => onOpenCollection(entry)}
        onLongPress={onLongPress && (() => onLongPress(entry))} />)) : null}
      {!artists && !collections && !artShelf ? spread(renderTracks(entries, entries, false, numbered)) : null}
      {request.isPaused ? (
        <Text accessibilityLiveRegion="polite" style={styles.intro}>Sin conexión. La lista se actualizará al reconectar.</Text>
      ) : request.isPending || request.isFetchingNextPage ? (
        <>
          {request.isFetchingNextPage || entries.length ? <RowSkeleton count={2} label={request.isFetchingNextPage ? 'Cargando más resultados' : 'Cargando'} />
            : <View accessible accessibilityLabel="Cargando" accessibilityLiveRegion="polite" />}
          {!entries.length && artShelf ? <View importantForAccessibility="no-hide-descendants"><PulseSkeleton style={styles.inlineActions}>
            {[0, 1].map(index => <View key={index} style={[styles.loadingCover, { width: layout.shelfArtSize, height: layout.shelfArtSize }]} />)}
          </PulseSkeleton></View> : null}
          {!entries.length && !artShelf ? <View importantForAccessibility="no-hide-descendants"><PulseSkeleton>
            {[0, 1].map(index => (
              <View key={index} style={styles.trackRow}>
                <View style={styles.loadingCover} />
                <View style={styles.loadingCopy}><View style={styles.loadingTitle} /><View style={styles.loadingArtist} /></View>
              </View>
            ))}
          </PulseSkeleton></View> : null}
        </>
      ) : request.isError ? (
        <>
          <Text accessibilityRole="alert" style={styles.intro}>
            {request.isFetchNextPageError ? 'No se pudo cargar la página siguiente.' : 'No se pudo cargar. Comprueba tu conexión.'}
          </Text>
          <ActionButton icon="refresh-cw" disabled={request.isFetching}
            onPress={() => request.isFetchNextPageError ? request.fetchNextPage({ cancelRefetch: false }) : request.refetch()}>
            Reintentar
          </ActionButton>
        </>
      ) : !entries.length && !request.hasNextPage ? <Text style={styles.intro}>{empty}</Text> : null}
      {request.hasNextPage && !request.isFetching && !request.isPaused && !request.isError ? (
        <View style={styles.spaceAbove}>
          <ActionButton icon="chevron-down" onPress={() => request.fetchNextPage({ cancelRefetch: false })}>Ver más</ActionButton>
        </View>
      ) : null}
    </>
  );
}
