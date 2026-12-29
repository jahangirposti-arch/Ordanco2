import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, spacing, type } from '../theme/tokens.js';
import { Artwork } from './Artwork.js';
import { PressableScale } from './motion.js';

const cover = 58;
// Fanned out, as the sleeves one is about to choose from.
const fan = [{ left: 0, turn: '-9deg', lift: 4 }, { left: 34, turn: '1deg', lift: -2 }, { left: 68, turn: '10deg', lift: 5 }];

/**
 * The way into Descubrir from Home: some of the `songs` it has, in the hand. While they are on their way it already has its place, so that
 * it moves nothing when they arrive.
 */
export function DiscoverTile({ songs, onOpen, largeText }) {
  const { color, styles } = useFolioTheme();
  const waiting = songs.length === 0;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel="Descubrir" accessibilityHint="Canciones nuevas a pantalla completa, desde el estribillo" accessibilityState={{ busy: waiting, disabled: waiting }}
      disabled={waiting} onPress={onOpen} scaleTo={.98} style={[ui.tile, { backgroundColor: color.listFill }]}>
      <View style={styles.grow}>
        <Text numberOfLines={largeText ? undefined : 1} style={[ui.title, { color: color.ink }]}>Descubrir</Text>
        <Text style={[styles.muted, ui.text]}>Canciones nuevas, desde el estribillo</Text>
      </View>
      {largeText ? null : <View pointerEvents="none" style={ui.fan}>
        {fan.map(({ left, turn, lift }, at) => (
          <View key={left} style={[ui.cover, { left, backgroundColor: color.wash, transform: [{ translateY: lift }, { rotate: turn }] }]}>
            {songs[at] ? <Artwork track={songs[at]} size={cover} radius={corner.sm} /> : null}
          </View>
        ))}
      </View>}
    </PressableScale>
  );
}

const ui = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 92, paddingVertical: spacing.sm, paddingStart: spacing.lg, paddingEnd: spacing.xl, marginBottom: spacing.md,
    borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden' },
  title: { ...type.title1, fontSize: 27, lineHeight: 31 },
  text: { marginTop: 1 },
  fan: { width: 68 + cover, height: cover },
  cover: { position: 'absolute', top: 0, width: cover, height: cover, borderRadius: corner.sm, shadowColor: '#000000', shadowOpacity: .3, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
});
