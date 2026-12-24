import React, { useRef } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Artwork, artworkTone } from './Artwork.js';
import { liftCover } from './coverLift.js';
import { longPress } from './longPress.js';
import { PressableScale } from './motion.js';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { artworkRadius } from '../theme/tokens.js';
import { useWarmTone } from '../theme/pictureTone.js';
import { useShelfEdge } from '../theme/useLayout.js';

/**
 * A cover with its title. One that `opens` a page has that page grow out of its cover (RouteScreen); `tone` gives the
 * picture whose colours that page takes, for them to be ready when it comes.
 * @param {any} props
 */
export function CoverTile({ title, detail, size, label, cover, onPress, onLongPress, centered = false, opens = false, tone = undefined, titleLines = 2 }) {
  const { styles, reduceMotion } = useFolioTheme();
  const screen = useSafeAreaFrame();
  const view = useRef(null);
  const warm = useWarmTone();
  const press = opens && onPress && !reduceMotion ? () => liftCover(view.current, cover, artworkRadius(size), screen, onPress) : onPress;
  return (
    <PressableScale accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label} disabled={!onPress} onPress={press} onPressIn={tone && (() => warm(tone()))} {...longPress(onLongPress)}
      style={[{ width: size }, centered && ui.centered]}>
      {opens ? <View ref={view} collapsable={false}>{cover}</View> : cover}
      <Text style={[styles.releaseTitle, centered && ui.centerText]} numberOfLines={titleLines}>{title}</Text>
      {detail ? <Text style={[styles.muted, centered && ui.centerText]} numberOfLines={1}>{detail}</Text> : null}
    </PressableScale>
  );
}

export function CoverShelf({ entries, size, onSelect, onLongPress, playable = false, detail }) {
  const { styles } = useFolioTheme();
  const edge = useShelfEdge();
  return (
    <FlatList horizontal data={entries} keyExtractor={entry => entry.id} showsHorizontalScrollIndicator={false}
      style={edge.style} contentContainerStyle={[styles.releaseShelf, edge.content]} keyboardShouldPersistTaps="handled" initialNumToRender={4} windowSize={3}
      maxToRenderPerBatch={4} removeClippedSubviews
      renderItem={({ item }) => (
        <CoverTile title={item.title} detail={detail ? detail(item) : item.artist} size={size} opens={!playable} tone={playable ? undefined : () => artworkTone(item)}
          label={playable ? 'Reproducir ' + item.title + ', de ' + item.artist : 'Abrir ' + item.title}
          onPress={() => onSelect(item)} onLongPress={onLongPress ? () => onLongPress(item) : undefined} cover={(
            <View>
              <Artwork track={item} size={size} />
              {playable ? <View style={styles.coverPlay} pointerEvents="none">
                <Feather accessible={false} name="play" size={15} color={heroColor.buttonText} style={ui.playGlyph} />
              </View> : null}
            </View>
          )} />
      )} />
  );
}

const ui = StyleSheet.create({
  centered: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  playGlyph: { marginStart: 2 },
});
