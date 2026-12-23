import React, { useEffect, useState } from 'react';
import { Image as NativeImage, PixelRatio, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { onlineManager } from '@tanstack/react-query';
import { includedTracks } from '../catalog/catalog.js';
import { fullResolution, withoutBands } from '../library/videoThumbnails.js';
import { useFolioTheme } from '../theme/appearance.js';
import { artworkRadius, fallbackCover } from '../theme/tokens.js';
import { distinctCovers } from './distinctCovers.js';

const bundledCovers = new Map(includedTracks.map(track => [track.id, track.artworkAsset]));

function CoverImage({ urls, thumbnail, priority = 'normal', onExhausted, onLoad, contentFit = 'cover', style }) {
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
  return uri ? <Image key={uri} accessible={false} source={{ uri }} cachePolicy="memory-disk" contentFit={contentFit}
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

/** Where a page finds the colour of a cover: its image, smallest first, or the generated cover's own colour. */
export function artworkTone(track) {
  const bundled = bundledCoverFor(track);
  return { urls: bundled ? [NativeImage.resolveAssetSource(bundled).uri] : artworkUrls(track, 64), fallback: fallbackCover(track).base };
}

/** The generated cover: a deep gradient, a soft glow off its centre and a thin ring, as in the identity. */
function GeneratedCover({ cover, base, diameter }) {
  const glow = Math.round(diameter * .62);
  const ring = Math.round(diameter * .74);
  return (
    <>
      <LinearGradient pointerEvents="none" colors={[cover.edge, base]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={coverLayers.fill} />
      <View pointerEvents="none" style={[coverLayers.glow, { width: glow * 1.6, height: glow * 1.6, borderRadius: glow, backgroundColor: cover.glow, opacity: .14 }]} />
      <View pointerEvents="none" style={[coverLayers.glow, { width: glow, height: glow, borderRadius: glow / 2, backgroundColor: cover.glow, opacity: .32 }]} />
      <View pointerEvents="none" style={[coverLayers.glow, { width: glow * .45, height: glow * .45, borderRadius: glow, backgroundColor: cover.glow, opacity: .55 }]} />
      <View pointerEvents="none" style={[coverLayers.glow, { width: ring, height: ring, borderRadius: ring / 2, borderWidth: 1, borderColor: cover.glow, opacity: .35 }]} />
    </>
  );
}

const coverLayers = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  glow: { position: 'absolute' },
});

/**
 * A cover. Under the image, while it loads or when there is none, lies one of the identity's generated covers: a
 * deep gradient lit by a soft glow and a thin ring, picked from the song so it never changes. A plain cover is the
 * image alone: drawn translucent, nothing under it shows through (Android fades each part of a view on its own).
 */
export const Artwork = React.memo(function Artwork({ track, size, height = size, highResolution = false, radius, plain = false, onExhausted, onLoad }) {
  const { styles } = useFolioTheme();
  const bundledCover = bundledCoverFor(track);
  const urls = artworkUrls(track, size, highResolution);
  const generated = fallbackCover(track);
  // A song's own stored colour belongs to the catalogue it came from: the sleeve always takes the identity's.
  const sleeve = generated.base;
  const diameter = Math.min(size, height);

  return (
    <View accessible={false} style={[styles.art, { width: size, height, backgroundColor: plain ? 'transparent' : sleeve, borderRadius: radius ?? artworkRadius(diameter) }]}>
      {bundledCover ? (
        <Image accessible={false} source={bundledCover} contentFit="cover" recyclingKey={track.id} style={styles.coverImage} />
      ) : track.kind === 'station' ? (
        <>
          {/* Station logos are drawn whole on their tint instead of cropped like album covers. */}
          {urls.length ? <CoverImage key={urls.join('|')} urls={urls} contentFit="contain" onExhausted={onExhausted} onLoad={onLoad}
            style={{ margin: Math.round(diameter * .14) }} />
            : <Feather accessible={false} name="radio" size={Math.round(diameter * .34)} color="#FFFFFFCC" />}
        </>
      ) : (
        <>
          {plain ? null : <GeneratedCover cover={generated} base={sleeve} diameter={diameter} />}
          {urls.length ? <CoverImage key={urls.join('|')} urls={urls} priority={highResolution || size >= 210 ? 'high' : 'normal'}
            thumbnail={highResolution && !preferSmallArtwork ? track.thumbnailUrl : undefined}
            onExhausted={onExhausted} onLoad={onLoad} /> : null}
        </>
      )}
    </View>
  );
});

/** A cover that fills its parent at the best quality there is, also with Ahorro de datos. */
export function FullCover({ track }) {
  const bundled = bundledCoverFor(track);
  if (bundled) return <Image accessible={false} source={bundled} contentFit="cover" style={coverLayers.fill} />;
  const urls = fullResolution([...track.artworkLargeUrls ?? [], ...track.artworkUrls ?? [], track.artworkUrl,
    ...track.thumbnailUrls ?? [], track.thumbnailUrl].filter(Boolean));
  return <CoverImage key={urls.join('|')} urls={urls} thumbnail={artworkUrls(track, 64)[0]} priority="high" style={coverLayers.fill} />;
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
