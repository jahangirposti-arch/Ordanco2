import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { corner, durations, genreTones, spacing, type } from '../theme/tokens.js';
import { BrandArcs } from './BrandArcs.js';
import { PressableScale } from './motion.js';

const tileHeight = 84;
const arcsSize = 116;
// In the window of a computer there are as many in a row as fit, none narrower than this.
const narrowest = 158;
const arriving = FadeIn.duration(durations.base);

/** How many tiles there are in a row. */
export function genreColumns(layout) {
  if (layout.largeText) return 1;
  if (layout.desk) return Math.max(2, Math.min(8, Math.floor((layout.contentWidth + spacing.sm) / (narrowest + spacing.sm))));
  return layout.contentWidth >= 700 ? 4 : 2;
}

/**
 * Genres and moods to explore: a tile of a colour of its own for each, with its name at the top and the arcs of the logo in its
 * corner. The colours are the app's and not the catalogue's, so that they belong with the rest.
 * @param {{ items: { id: string, title: string }[], layout: any, onOpen: (at: number) => void }} props
 */
export function GenreTiles({ items, layout, onOpen }) {
  const { scheme } = useFolioTheme();
  const tones = genreTones(scheme);
  const columns = genreColumns(layout);
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  return (
    <Animated.View entering={arriving} style={ui.grid}>
      {items.map((item, at) => {
        const { ground, arcs, veil } = tones[at % tones.length];
        return (
          <PressableScale key={item.id} accessibilityRole="button" accessibilityLabel={`Explorar ${item.title}`} onPress={() => onOpen(at)} style={{ width }}>
            <View style={[ui.tile, { backgroundColor: ground }]}>
              {/* The two arcs of the logo running off the corner. */}
              <View pointerEvents="none" style={[ui.arcs, { opacity: veil }]}><BrandArcs size={arcsSize} tint={arcs} /></View>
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
  const columns = genreColumns(layout);
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  return (
    <View accessible accessibilityLabel="Cargando géneros" style={ui.grid}>
      {Array.from({ length: count }, (_, at) => <View key={at} style={[ui.tile, { width, backgroundColor: color.wash }]} />)}
    </View>
  );
}

const ui = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { minHeight: tileHeight, padding: spacing.md, borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden' },
  title: { ...type.headline, color: heroColor.text },
  // Under the first line of the name, so that a long one does not run through them.
  arcs: { position: 'absolute', top: 36, right: -34 },
});
