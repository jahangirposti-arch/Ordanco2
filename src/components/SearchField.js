import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { searchKind } from '../catalog/searchKinds.js';
import { GlassSurface, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { keyRadius, spacing } from '../theme/tokens.js';
import { IconButton } from './Controls.js';

/** How big the magnifier of the field is in the dock. */
export const bareMagnifier = 22;

/** How the window of a computer finds it, to write in it at once (useDesktop.js). */
export const searchFieldId = 'search-field';

/**
 * The field of Buscar: at the foot of the screen on a phone, where the thumb is (FoldingDock), and over the results where the
 * bar with the tabs has to stay (tablets, large text, a phone on its side). In the first case it is `bare`, inside the glass
 * of the dock, which has the magnifier: it leaves its place. `onChange` gets what is written and `onSubmit` what the keyboard's button sends.
 */
export function SearchField({ query, kind, onChange, onSubmit, bare = false }) {
  const { color, styles, scheme } = useFolioTheme();
  const native = useNativeGlass();
  const input = useRef(null);
  const [focused, setFocused] = useState(false);
  const { label, placeholder } = searchKind(kind);
  const content = (
    <>
      {bare ? <View style={ui.magnifier} /> : <Ionicons accessible={false} name="search" size={19} color={color.accent} />}
      <TextInput ref={input} nativeID={searchFieldId} accessibilityLabel={`Buscar ${label.toLowerCase()}`} placeholder={placeholder}
        autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => onSubmit(query)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        keyboardAppearance={scheme === 'light' ? 'light' : 'dark'} placeholderTextColor={color.soft}
        selectionColor={color.accent} value={query} maxLength={160} onChangeText={onChange} style={styles.input} />
      {query ? <IconButton icon="x-circle" iconSize={18} label="Borrar búsqueda" tint={color.faint} onPress={() => {
        onChange('');
        input.current?.focus();
      }} /> : null}
    </>
  );
  if (bare) return <View style={[styles.search, ui.bare]}>{content}</View>;
  const style = [styles.search, ui.field, focused && styles.searchFocused];
  // iOS 26: the field is Liquid Glass, as in the system's own search fields.
  return native ? <GlassSurface radius={24} style={[style, ui.clear]}>{content}</GlassSurface> : <View style={style}>{content}</View>;
}

const ui = StyleSheet.create({
  // A capsule, like the segmented bar under it; on a computer both are keys.
  field: { borderRadius: keyRadius(48), paddingStart: spacing.lg },
  bare: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', paddingStart: 18, paddingEnd: spacing.xs },
  magnifier: { width: bareMagnifier },
  clear: { backgroundColor: 'transparent' },
});
