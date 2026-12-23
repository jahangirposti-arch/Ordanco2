import React from 'react';
import { FlatList } from 'react-native';
import { ArtworkCollage, CreatorAvatar, artworkTone } from './Artwork.js';
import { distinctCovers } from './distinctCovers.js';
import { SectionHeader } from './Controls.js';
import { CoverTile } from './CoverShelf.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useShelfEdge } from '../theme/useLayout.js';

export const mixCollections = [
  { id: 'daily', title: 'Mix del día', caption: 'Cambia cada día' },
  { id: 'weekly', title: 'Descubrimiento semanal', caption: 'Artistas nuevos cada semana' },
  { id: 'similar', title: 'Más de lo que te gusta' },
  { id: 'favorites', title: 'Tus favoritas' },
  { id: 'replay', title: 'En bucle', caption: 'Lo que más escuchas' },
];

const numberFormat = new Intl.NumberFormat('es');
const itemKey = item => item.id;

function Shelf({ items, itemSize, renderItem }) {
  const { styles } = useFolioTheme();
  const edge = useShelfEdge();
  return (
    <FlatList horizontal showsHorizontalScrollIndicator={false} data={items} extraData={itemSize}
      keyExtractor={itemKey} initialNumToRender={4} windowSize={3}
      style={edge.style} contentContainerStyle={[styles.releaseShelf, edge.content]} renderItem={renderItem} />
  );
}

export function mixItems(mixes) {
  return mixCollections.flatMap(({ id, title, caption }) => {
    const tracks = mixes[id];
    if (!tracks?.length) return [];
    const withArt = tracks.filter(track => track.artworkAsset || track.artworkUrl || track.artworkUrls?.length);
    return [{ id, title, caption, tracks, artwork: distinctCovers(withArt.length ? withArt : tracks) }];
  });
}

export function MixShelf({ mixes, layout, onOpen, onMenu }) {
  const size = Math.max(2, Math.floor(layout.shelfArtSize / 2) * 2);
  const items = mixItems(mixes);
  if (!items.length) return null;
  return (
    <>
      <SectionHeader title="Hecho para ti" caption="Mezclas a partir de lo que escuchas y guardas" />
      <Shelf items={items} itemSize={size} renderItem={({ item }) => {
        const amount = `${numberFormat.format(item.tracks.length)} ${item.tracks.length === 1 ? 'canción' : 'canciones'}`;
        return (
          <CoverTile opens tone={() => artworkTone(item.tracks[0])} title={item.title} detail={item.caption ?? amount} size={size} label={`Abrir ${item.title}, ${amount}`}
            onPress={() => onOpen({ id: item.id, title: item.title, tracks: item.tracks })}
            onLongPress={() => onMenu({ id: item.id, title: item.title, tracks: item.tracks })}
            cover={<ArtworkCollage tracks={item.artwork} size={size} />} />
        );
      }} />
    </>
  );
}

export function ArtistShelf({ title, caption, artists, layout, onArtist, onMenu }) {
  const size = Math.min(120, Math.max(88, Math.floor(layout.shelfArtSize * .78)));
  if (!artists?.length) return null;
  return (
    <>
      <SectionHeader title={title} caption={caption} />
      <Shelf items={artists} itemSize={size} renderItem={({ item }) => (
        <CoverTile centered title={item.name} detail={item.detail} size={size} label={item.readOnly ? item.name : `Ver artista: ${item.name}`}
          onPress={item.readOnly ? undefined : () => onArtist(item)} onLongPress={onMenu && !item.readOnly ? () => onMenu(item) : undefined} cover={<CreatorAvatar creator={item} size={size} />} />
      )} />
    </>
  );
}
