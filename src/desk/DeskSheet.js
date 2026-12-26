import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFolioTheme } from '../theme/appearance.js';
import { elevation } from '../theme/tokens.js';
import { DeskKey } from './DeskKey.js';

/** A small sheet in the middle of the window, over the page: its title and the key that closes it, and what it is for under them. */
export function DeskSheet({ title, width: wanted = 460, onClose, children }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  return (
    <Modal transparent visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" tabIndex={-1} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }]} />
      <View pointerEvents="box-none" style={ui.place}>
        <View style={[ui.card, elevation(2, color), { width: Math.min(wanted, width - 32), maxHeight: height - 72, backgroundColor: color.elevated, borderColor: color.lineStrong }]}>
          <View style={ui.head}>
            <Text accessibilityRole="header" numberOfLines={1} style={[styles.grow, ui.title, { color: color.ink }]}>{title}</Text>
            <DeskKey icon="x" iconSize={18} size={32} label="Cerrar" onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const ui = StyleSheet.create({
  place: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: 20, paddingEnd: 12, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
});
