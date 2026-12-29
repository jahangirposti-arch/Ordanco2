import React, { useEffect, useRef } from 'react';
import { Image as NativeImage, StyleSheet, View } from 'react-native';
import { allowHoverCovers } from '../../desktop/bridge/hoverCovers.js';
import { followPointer, LivingCover as Living } from '../../desktop/bridge/livingCover.js';
import { useFolioTheme } from '../theme/appearance.js';
import { artworkUrls, bestAddresses, pictureSource } from './Artwork.js';
import { distinctCovers } from './distinctCovers.js';

/** The addresses of a cover, the best first: the song's own or the drawing the app gives it. `whole` is for the size of a window. */
function addressesOf(track, size, whole = false) {
  const own = track.artworkAsset ? [] : whole ? bestAddresses(track) : artworkUrls(track, size, true);
  const drawn = NativeImage.resolveAssetSource(pictureSource(track, size))?.uri;
  return [...new Set([...own, drawn].filter(Boolean))];
}

// As large as the window it is worth all the detail there is, and has many more points to draw.
const ofWindow = { sharp: 2560, rate: 30, dust: 1.5, shine: .5 };

/** Where each picture of a mosaic goes, as ArtworkCollage puts them. */
const places = {
  2: [{ width: .5 }, { x: .5, width: .5 }],
  3: [{ width: .5 }, { x: .5, width: .5, height: .5 }, { x: .5, y: .5, width: .5, height: .5 }],
  4: [{ width: .5, height: .5 }, { x: .5, width: .5, height: .5 }, { y: .5, width: .5, height: .5 }, { x: .5, y: .5, width: .5, height: .5 }],
};

function partsOf(track, tracks, size, zoom, whole, aim) {
  const covers = track ? [track] : distinctCovers(tracks ?? []);
  if (covers.length < 2) return covers.map(cover => ({ address: addressesOf(cover, size, whole), zoom, aim }));
  return covers.map((cover, at) => ({ ...places[covers.length][at], address: addressesOf(cover, size / 2) }));
}

/**
 * Over a cover, the same one alive while it is `playing`, and still, as the picture it is, when it stops. With `music` it
 * beats with what sounds. `track` is what it is of, or `tracks` the ones of a mosaic; `zoom` how much closer it is seen, and `whole` that it
 * is as large as the window, and of its shape: then `aim` is which part of it is seen (useCoverAim).
 */
export function LivingCover({ track, tracks, size, playing, zoom = 1, music = true, whole = false, aim }) {
  const { reduceMotion, livingCovers } = useFolioTheme();
  const on = livingCovers !== false && !reduceMotion && track?.kind !== 'station';
  const place = useRef(null);
  const living = useRef(/** @type {Living | null} */ (null));
  useEffect(() => {
    if (!on) return undefined;
    const element = /** @type {any} */ (place.current);
    const cover = new Living(whole ? ofWindow : undefined);
    living.current = cover;
    element.append(cover.canvas);
    // At the head of a page it is behind all the rest of it, which is what has the pointer.
    const stop = followPointer(element.parentElement, cover, element.closest('[data-picture-page]') ?? undefined);
    return () => {
      stop();
      living.current = null;
      cover.destroy();
    };
  }, [on, whole]);
  // What it is of, as a text: the songs are other objects each time the library changes, and their covers are not.
  const picture = on ? JSON.stringify(partsOf(track, tracks, size, zoom, whole, aim)) : '';
  useEffect(() => { if (picture.length > 2) living.current?.show(JSON.parse(picture), picture); }, [on, picture]);
  useEffect(() => { living.current?.live(playing, music); }, [on, playing, music]);
  return <View ref={place} pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 'inherit' }]} />;
}

export function setLivingCovers(on) {
  allowHoverCovers(on);
}
