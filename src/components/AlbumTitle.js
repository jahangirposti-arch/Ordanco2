import React from 'react';
import { useAlbumLetters } from '../library/useAlbumLetters.js';
import { ArtistName } from './ArtistName.js';

/**
 * The title of an album (`name`, without what says which edition it is) in letters that have to do with what it is about, and in the colours
 * of its cover. `album` is what is known of it, for useAlbumLetters.js; the rest is for ArtistName.js.
 */
export function AlbumTitle({ album, name, ...rest }) {
  const { letters, waiting } = useAlbumLetters(album);
  return <ArtistName name={name} whole={album.title} letters={letters} waiting={waiting} {...rest} />;
}
