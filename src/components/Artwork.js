import React, { useEffect, useState } from 'react';
import { Image as NativeImage, PixelRatio, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { onlineManager } from '@tanstack/react-query';
import { includedTracks } from '../catalog/catalog.js';
import { fullResolution, withoutBands } from '../library/videoThumbnails.js';
import { useFolioTheme } from '../theme/appearance.js';
import { coverIndex } from '../theme/coverIndex.js';
import { artworkRadius, fallbackCover } from '../theme/tokens.js';
import { distinctCovers } from './distinctCovers.js';

/** The covers of the identity, in the order of `fallbackCovers` (tokens.js), which has their colours. */
export const drawnCovers = Object.freeze([
  require('../../assets/covers/sunset.png'), require('../../assets/covers/circles.png'), require('../../assets/covers/road.png'),
  require('../../assets/covers/arches.png'), require('../../assets/covers/waves.png'), require('../../assets/covers/squares.png'),
  require('../../assets/covers/discs.png'), require('../../assets/covers/bars.png'),
]);

const bundledCovers = new Map(includedTracks.map(track => [track.id, track.artworkAsset]));

function CoverImage({ urls, thumbnail, priority = 'normal', onExhausted, onLoad, contentFit = 'cover', contentPosition, style }) {
  const { styles, reduceMotion } = useFolioTheme();
  const [attempt, setAttempt] = useState(0);
  const uri = urls[attempt];
  useEffect(() => {
    if (uri || !urls[0]?.startsWith('https://')) return;
    return onlineManager.subscribe(online => { if (online) setAttempt(0); });
  }, [uri, urls]);
  useEffect(() => {
    if (!uri) onExhausted?.();
  }, [uri, onExhausted]);
  return uri ? <Image key={uri} accessible={false} source={{ uri }} cachePolicy="memory-disk" contentFit={contentFit} contentPosition={contentPosition}
    placeholder={thumbnail && thumbnail !== uri ? { uri: thumbnail } : undefined} placeholderContentFit={contentFit}
    priority={priority} transition={reduceMotion ? 0 : 100} recyclingKey={uri} style={[styles.coverImage, style]}
    onLoad={onLoad} onError={() => setAttempt(current => current === attempt ? current + 1 : current)} /> : null;
}

let preferSmallArtwork = false;

/** With Ahorro de datos on a mobile network, covers use the smallest size the catalog offers. */
export function setArtworkDataSaver(value) {
  preferSmallArtwork = value === true;
}

export function artworkUrls(track, size, highResolution = false) {
  const regular = track.artworkUrls?.length ? track.artworkUrls : [track.artworkUrl];
  const small = track.thumbnailUrls?.length ? track.thumbnailUrls : [track.thumbnailUrl];
  const large = track.artworkLargeUrls ?? [];
  const hd = !preferSmallArtwork && (highResolution || PixelRatio.getPixelSizeForLayoutSize(size) > 480);
  const order = preferSmallArtwork ? [...small, ...regular, ...large] : hd ? [...large, ...regular, ...small]
    : size <= 64 ? [...small, ...regular, ...large] : [...regular, ...small, ...large];
  return withoutBands(order.filter(Boolean), hd);
}

function bundledCoverFor(track) {
  return track.artworkAsset ?? bundledCovers.get(track.id);
}

/** The best image source for a cover at a given size, or null when the track has no artwork. */
export function artworkSource(track, size) {
  if (!track) return null;
  const bundled = bundledCoverFor(track);
  if (bundled) return bundled;
  const [uri] = artworkUrls(track, size);
  return uri ? { uri } : null;
}

/** The same, with the drawn cover of a song that has no picture of its own: for what always needs one. */
export function pictureSource(track, size) {
  return artworkSource(track, size) ?? (track ? drawnCovers[coverIndex(track)] : null);
}

/**
 * The address of a song's cover, for the lock screen, which cannot draw one by itself: the song's own, or the one that comes in
 * the app for it. A station without a logo has none, and neither has Android once installed, which gives those pictures no address.
 */
export function coverAddress(track) {
  if (track.artworkUrl || track.kind === 'station' || track.live) return track.artworkUrl;
  const uri = NativeImage.resolveAssetSource(bundledCoverFor(track) ?? drawnCovers[coverIndex(track)])?.uri;
  // On Windows the covers of the app are addresses of its own page.
  return /^(?:(?:https?|file):|\/)/.test(uri ?? '') ? uri : undefined;
}

/** Where a page finds the colour of a cover: its image, smallest first, or the generated cover's own colour. */
export function artworkTone(track) {
  const bundled = bundledCoverFor(track);
  return { urls: bundled ? [NativeImage.resolveAssetSource(bundled).uri] : artworkUrls(track, 64), fallback: fallbackCover(track).base };
}

const coverLayers = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
});

/**
 * A cover. A song without a picture, or whose picture cannot be had, gets one of the identity's drawn covers, picked from
 * the song so it never changes; one whose picture is on its way waits on the colour of its drawn cover, so that no other
 * cover flashes before its own. A plain cover is the image alone: drawn translucent, nothing under it shows through
 * (Android fades each part of a view on its own).
 */
export const Artwork = React.memo(function Artwork({ track, size, height = size, highResolution = false, radius, plain = false, onExhausted, onLoad }) {
  const { styles } = useFolioTheme();
  const bundledCover = bundledCoverFor(track);
  const urls = artworkUrls(track, size, highResolution);
  // A song's own stored colour belongs to the catalogue it came from: the sleeve always takes the identity's.
  const sleeve = fallbackCover(track).base;
  const diameter = Math.min(size, height);
  const asked = urls.join('|');
  // The pictures that did not come, by their addresses: a list gives the same view to another song.
  const [missing, setMissing] = useState('');
  const exhausted = () => {
    setMissing(asked);
    onExhausted?.();
  };

  return (
    <View accessible={false} style={[styles.art, { width: size, height, backgroundColor: plain ? 'transparent' : sleeve, borderRadius: radius ?? artworkRadius(diameter) }]}>
      {bundledCover ? (
        <Image accessible={false} source={bundledCover} contentFit="cover" recyclingKey={track.id} style={styles.coverImage} />
      ) : track.kind === 'station' ? (
        <>
          {/* Station logos are drawn whole on their tint instead of cropped like album covers. */}
          {urls.length ? <CoverImage key={asked} urls={urls} contentFit="contain" onExhausted={exhausted} onLoad={onLoad}
            style={{ margin: Math.round(diameter * .14) }} />
            : <Feather accessible={false} name="radio" size={Math.round(diameter * .34)} color="#FFFFFFCC" />}
        </>
      ) : (
        <>
          {!plain && (!asked || missing === asked) ? <Image accessible={false} source={drawnCovers[coverIndex(track)]} contentFit="cover" cachePolicy="memory" style={styles.coverImage} /> : null}
          {urls.length ? <CoverImage key={asked} urls={urls} priority={highResolution || size >= 210 ? 'high' : 'normal'}
            thumbnail={highResolution && !preferSmallArtwork ? track.thumbnailUrl : undefined}
            onExhausted={exhausted} onLoad={onLoad} /> : null}
        </>
      )}
    </View>
  );
});

/** The addresses of a cover, the one of the best quality first. */
export const bestAddresses = track => fullResolution([...track.artworkLargeUrls ?? [], ...track.artworkUrls ?? [], track.artworkUrl,
  ...track.thumbnailUrls ?? [], track.thumbnailUrl].filter(Boolean));

/** What a cover shows where not all of it fits: `aim`, from its top (0) to its foot (1). @returns {{ top: `${number}%`, left: '50%' }} */
export const aimedAt = aim => ({ top: `${Math.round(aim * 100)}%`, left: '50%' });

/** A cover that fills its parent at the best quality there is, also with Ahorro de datos. `aim` is which part of it is seen (aimedAt). */
export function FullCover({ track, onLoad, aim = .5 }) {
  const bundled = bundledCoverFor(track);
  if (bundled) return <Image accessible={false} source={bundled} contentFit="cover" contentPosition={aimedAt(aim)} onLoad={onLoad} style={coverLayers.fill} />;
  const urls = bestAddresses(track);
  return <CoverImage key={urls.join('|')} urls={urls} thumbnail={artworkUrls(track, 64)[0]} priority="high" contentPosition={aimedAt(aim)} onLoad={onLoad} style={coverLayers.fill} />;
}

/** Up to four covers of these songs, none of them twice. */
export function ArtworkCollage({ tracks, size, radius }) {
  const { styles } = useFolioTheme();
  const covers = distinctCovers(tracks);
  if (covers.length < 2) return <Artwork track={covers[0] ?? {}} size={size} radius={radius} />;
  const half = size / 2;
  const artwork = track => <Artwork key={track.id} track={track} size={half} radius={0} />;
  return (
    <View style={[styles.artworkCollage, { width: size, height: size, borderRadius: radius ?? artworkRadius(size) }]}>
      {covers.length === 4 ? covers.map(artwork) : <>
        <Artwork track={covers[0]} size={half} height={size} radius={0} />
        {covers.length === 2 ? <Artwork track={covers[1]} size={half} height={size} radius={0} />
          : <View>{covers.slice(1).map(artwork)}</View>}
      </>}
    </View>
  );
}

export function CreatorAvatar({ creator, size }) {
  const { styles } = useFolioTheme();
  const urls = creator.artworkUrls?.length ? creator.artworkUrls : [creator.artworkUrl].filter(Boolean);
  return (
    <View accessible={false} style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text allowFontScaling={false} style={[styles.avatarInitial, { fontSize: Math.round(size * .4) }]}>{Array.from(creator.name)[0]?.toUpperCase()}</Text>
      {urls.length ? <CoverImage key={urls.join('|')} urls={urls} /> : null}
    </View>
  );
}
