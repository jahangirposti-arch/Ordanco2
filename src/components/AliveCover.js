import React from 'react';
import { View } from 'react-native';
import { artworkRadius } from '../theme/tokens.js';
import { LivingCover } from './LivingCover.js';

/**
 * The cover at the head of a page, alive where it can be (LivingCover): `children` is the cover as it is drawn, and `track`, or
 * the `tracks` of a mosaic, the pictures it is made of.
 * @param {{ track?: any, tracks?: any[], size: number, radius?: number, children: React.ReactNode }} props
 */
export function AliveCover({ track, tracks, size, radius, children }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius ?? artworkRadius(size), overflow: 'hidden' }}>
      {children}
      <LivingCover track={track} tracks={tracks} size={size} playing music={false} />
    </View>
  );
}
