import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { getMusicProviderById } from '../catalog/musicProvider.js';
import { CreatorAvatar } from './Artwork.js';

/** What the catalogue knows of an artist. Its page and the small portrait beside a name share the same answer. */
export function artistProfileQuery({ id, providerId }) {
  return {
    queryKey: ['artist-profile', providerId, id], enabled: Boolean(id) && (providerId === 'youtube' || providerId === 'audius'),
    staleTime: 30 * 60_000, queryFn: ({ signal }) => getMusicProviderById(providerId).getArtist(id, signal),
  };
}

/** The portrait of an artist of whom only the name and the id are known; the initial until it arrives. */
export function ArtistAvatar({ artist, size }) {
  const { data } = useQuery(artistProfileQuery(artist));
  return <CreatorAvatar creator={{ name: artist.name, artworkUrl: data?.thumbnailUrl ?? data?.artworkUrl }} size={size} />;
}
