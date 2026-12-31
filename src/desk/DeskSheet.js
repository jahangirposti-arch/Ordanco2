import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GlassDialog } from '../components/GlassDialog.js';
import { useFolioTheme } from '../theme/appearance.js';
import { DeskKey } from './DeskKey.js';

/** A small sheet in the middle of the window, over the page: its title and the key that closes it, and what it is for under them. */
export function DeskSheet({ title, width: wanted = 460, onClose, children }) {
  const { color, styles } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  return (
    <GlassDialog radius={18} style={{ width: Math.min(wanted, width - 32), maxHeight: height - 72 }} onClosed={onClose}>
      {leave => <>
        <View style={ui.head}>
          <Text accessibilityRole="header" numberOfLines={1} style={[styles.grow, ui.title, { color: color.ink }]}>{title}</Text>
          <DeskKey icon="x" iconSize={18} size={32} label="Cerrar" onPress={() => leave()} />
        </View>
        {children}
      </>}
    </GlassDialog>
  );
}

const ui = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: 20, paddingEnd: 12, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
});
