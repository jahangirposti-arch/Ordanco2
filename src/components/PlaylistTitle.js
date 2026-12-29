import React from 'react';
import { usePlaylistLetters } from '../library/usePlaylistLetters.js';
import { ArtistName } from './ArtistName.js';

/**
 * The name of a playlist of the listener (`name`, or its whole title) in the letters they chose or in some that go with what it is for, and in the
 * colours of its cover. `list` and its `tracks` are for usePlaylistLetters.js; the rest is for ArtistName.js.
 */
export function PlaylistTitle({ list, tracks, name = list.title, ...rest }) {
  const { letters, waiting } = usePlaylistLetters(list, tracks);
  return <ArtistName name={name} whole={list.title} letters={letters} waiting={waiting} {...rest} />;
}
