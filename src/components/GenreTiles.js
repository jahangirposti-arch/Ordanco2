import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { corner, durations, spacing, type } from '../theme/tokens.js';
import { GenreArt } from './GenreArt.js';
import { PressableScale } from './motion.js';
import { useCoverLift } from './useCoverLift.js';

const tileHeight = 84;
// In the window of a computer there are as many in a row as fit, none narrower than this.
const narrowest = 158;
const arriving = FadeIn.duration(durations.base);

/** How many tiles there are in a row. */
export function genreColumns(layout) {
  if (layout.largeText) return 1;
  if (layout.desk) return Math.max(2, Math.min(8, Math.floor((layout.contentWidth + spacing.sm) / (narrowest + spacing.sm))));
  return layout.contentWidth >= 700 ? 4 : 2;
}

/** One of them. Its page grows out of it (RouteScreen), and goes back into it. */
function GenreTile({ title, look, width, largeText, onPress }) {
  const { scheme } = useFolioTheme();
  const drawn = (
    <View style={[ui.tile, { width }]}>
      <GenreArt look={look} scheme={scheme} />
      <Text style={ui.title} numberOfLines={largeText ? undefined : 2}>{title}</Text>
    </View>
  );
  const { view, press } = useCoverLift({ cover: drawn, radius: corner.lg, square: false, onPress });
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Explorar ${title}`} style={{ width }} onPress={press}>
      <View ref={view} collapsable={false}>{drawn}</View>
    </PressableScale>
  );
}

/**
 * Genres and moods to explore: a tile of a colour of its own for each, with its name at the top and the arcs of the logo running
 * off its corner. The colours are the app's and not the catalogue's, so that they belong with the rest. `onOpen` is given the place
 * of the tile, which is also how its page looks (GenreArt).
 * @param {{ items: { id: string, title: string }[], layout: any, onOpen: (at: number) => void }} props
 */
export function GenreTiles({ items, layout, onOpen }) {
  const columns = genreColumns(layout);
  const width = Math.floor((layout.contentWidth - spacing.sm * (columns - 1)) / columns);
  return (
    <Animated.View entering={arriving} style={ui.grid}>
      {items.map((item, at) => <GenreTile key={item.id} title={item.title} look={at} width={width} largeText={layout.largeText} onPress={() => onOpen(at)} />)}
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
});
