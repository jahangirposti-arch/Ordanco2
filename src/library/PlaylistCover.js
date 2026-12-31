import React from 'react';
import { Artwork, ArtworkCollage, artworkTone } from '../components/Artwork.js';
import { distinctCovers } from '../components/distinctCovers.js';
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

/** What the cover of a playlist is made of, for the one at the head of its page (AliveCover): one picture, or the songs of a mosaic. */
export function playlistArt(list, tracksById) {
  const chosen = chosenCover(list);
  const tracks = chosen ? [] : coverTracks(list, tracksById);
  return tracks.length ? { tracks } : { track: chosen ?? { id: list.id } };
}

/** A cover chosen by the listener, otherwise a collage of the first four covers of its songs, or a drawn cover while it has none. */
export function PlaylistCover({ list, tracksById, size, radius, highResolution = false }) {
  const chosen = chosenCover(list);
  if (chosen) return <Artwork track={chosen} size={size} radius={radius} />;
  const tracks = coverTracks(list, tracksById);
  if (tracks.length) return <ArtworkCollage tracks={tracks} size={size} radius={radius} highResolution={highResolution} />;
  return <Artwork track={{ id: list.id }} size={size} radius={radius} />;
}
