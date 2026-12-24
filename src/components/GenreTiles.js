import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { corner, durations, fallbackCovers, spacing, type } from '../theme/tokens.js';
import { BrandArcs } from './BrandArcs.js';
import { PressableScale } from './motion.js';

// The generated covers of the identity in an order that puts a warm one beside a cool one, in rows of two and of four.
const order = [2, 1, 5, 6, 4, 7, 0, 2].map(at => fallbackCovers[at]);
const tileHeight = 84;
const arcs = 104;
const arriving = FadeIn.duration(durations.base);

function columnsFor(layout) {
  return layout.largeText ? 1 : layout.contentWidth >= 700 ? 4 : 2;
}

/** The two arcs of the logo running off the corner of a tile, turned a little further in each one. */
function CornerArcs({ at, tint }) {
  return (
    <View pointerEvents="none" style={[ui.arcs, { transform: [{ rotate: `${at * 67}deg` }] }]}><BrandArcs size={arcs} tint={tint} /></View>
  );
}

/**
 * Genres and moods to explore: a sleeve of the identity for each, with the arcs of the logo in its corner. The colours come
 * from the generated covers and not from the catalogue, so that they belong with the rest of the app.
 * @param {{ items: { id: string, title: string }[], layout: any, onOpen: (at: number) => void }} props
 */
export function GenreTiles({ items, layout, onOpen }) {
  const columns = columnsFor(layout);
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  return (
    <Animated.View entering={arriving} style={ui.grid}>
      {items.map((item, at) => {
        const cover = order[at % order.length];
        return (
          <PressableScale key={item.id} accessibilityRole="button" accessibilityLabel={`Explorar ${item.title}`} onPress={() => onOpen(at)} style={{ width }}>
            <View style={[ui.tile, { backgroundColor: cover.base }]}>
              <LinearGradient pointerEvents="none" colors={[cover.edge, cover.base]} start={{ x: 1, y: 0 }} end={{ x: .15, y: 1 }} style={StyleSheet.absoluteFill} />
              <CornerArcs at={at} tint={cover.glow} />
              <Text style={ui.title} numberOfLines={layout.largeText ? undefined : 2}>{item.title}</Text>
            </View>
          </PressableScale>
        );
      })}
    </Animated.View>
  );
}

/** The place of the tiles while they are asked for, so that nothing under them moves when they come. */
export function GenreTilesSkeleton({ layout, count = 8 }) {
  const { color } = useFolioTheme();
  const columns = columnsFor(layout);
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  return (
    <View accessible accessibilityLabel="Cargando géneros" style={ui.grid}>
      {Array.from({ length: count }, (_, at) => <View key={at} style={[ui.tile, { width, backgroundColor: color.wash }]} />)}
    </View>
  );
}

const ui = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { minHeight: tileHeight, justifyContent: 'flex-end', padding: spacing.md, borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden' },
  title: { ...type.headline, color: heroColor.text },
  arcs: { position: 'absolute', top: -spacing.lg, right: -spacing.xl, opacity: .34 },
});
