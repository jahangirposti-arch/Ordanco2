import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';
import { PulseSkeleton } from './motion.js';

/**
 * The shapes of what is loading, where a "Cargando…" used to be: song rows, lines of text or a shelf of covers. They hold
 * the place of the content, so nothing jumps when it arrives, and pulse gently (still with Reduce Motion). Screen readers
 * hear `label` once.
 */
function Loading({ label, children }) {
  return (
    <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite" accessibilityState={{ busy: true }}>
      <PulseSkeleton>{children}</PulseSkeleton>
    </View>
  );
}

/** Rows shaped like songs (or artists, `round`). */
export function RowSkeleton({ count = 3, round = false, label = 'Cargando' }) {
  const { styles } = useFolioTheme();
  return (
    <Loading label={label}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.trackRow}>
          <View style={[styles.loadingCover, round && ui.round]} />
          <View style={styles.loadingCopy}>
            <View style={[styles.loadingTitle, { width: `${70 - index * 9}%` }]} />
            <View style={styles.loadingArtist} />
          </View>
        </View>
      ))}
    </Loading>
  );
}

/** Lines of a paragraph, the last one shorter. */
export function TextSkeleton({ lines = 4, label = 'Cargando' }) {
  const { color } = useFolioTheme();
  return (
    <Loading label={label}>
      <View style={ui.text}>
        {Array.from({ length: lines }, (_, index) => (
          <View key={index} style={[ui.line, { backgroundColor: color.wash, width: index === lines - 1 ? '58%' : `${96 - (index % 2) * 8}%` }]} />
        ))}
      </View>
    </Loading>
  );
}

/** A shelf: its title and the first covers, `size` wide. */
export function ShelfSkeleton({ size, label = 'Cargando' }) {
  const { color } = useFolioTheme();
  return (
    <Loading label={label}>
      <View style={ui.shelf}>
        <View style={[ui.shelfTitle, { backgroundColor: color.wash }]} />
        <View style={ui.covers}>
          {[0, 1, 2].map(index => <View key={index} style={{ width: size, height: size, borderRadius: 12, backgroundColor: color.wash }} />)}
        </View>
      </View>
    </Loading>
  );
}

const ui = StyleSheet.create({
  round: { borderRadius: 24 },
  text: { gap: 10, paddingVertical: spacing.xs },
  line: { height: 13, borderRadius: 6 },
  shelf: { marginTop: spacing.xl, gap: spacing.md },
  shelfTitle: { width: '46%', height: 20, borderRadius: 6 },
  covers: { flexDirection: 'row', gap: spacing.md, overflow: 'hidden' },
});
