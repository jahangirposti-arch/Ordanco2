import React from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Artwork, ArtworkCollage, artworkTone } from '../components/Artwork.js';
import { distinctCovers } from '../components/distinctCovers.js';
import { useFolioTheme } from '../theme/appearance.js';
import { artworkRadius } from '../theme/tokens.js';
import { playlistCoverUri } from './musicFiles.js';

function chosenCover(list) {
  return list.cover ? { id: 'cover:' + list.id + ':' + list.cover, artworkUrl: playlistCoverUri(list.cover) } : null;
}

function* titled(list, tracksById) {
  for (const id of list.ids) {
    const track = tracksById.get(id);
    if (track?.title) yield track;
  }
}

function coverTracks(list, tracksById) {
  return distinctCovers(titled(list, tracksById));
}

/** Where a page finds the colour of a playlist's cover: the chosen image, or the first song of the collage. */
export function playlistTone(list, tracksById) {
  return artworkTone(chosenCover(list) ?? coverTracks(list, tracksById)[0] ?? list);
}

/** A cover chosen by the listener, otherwise a collage generated from the first four covers of its songs. */
export function PlaylistCover({ list, tracksById, size, radius }) {
  const { styles, color } = useFolioTheme();
  const chosen = chosenCover(list);
  if (chosen) return <Artwork track={chosen} size={size} radius={radius} />;
  const tracks = coverTracks(list, tracksById);
  if (tracks.length) return <ArtworkCollage tracks={tracks} size={size} radius={radius} />;
  return (
    <View style={[styles.art, styles.coverFallback, { width: size, height: size, borderRadius: radius ?? artworkRadius(size) }]}>
      <Feather accessible={false} name="music" size={Math.round(size * .3)} color={color.accent} />
    </View>
  );
}
