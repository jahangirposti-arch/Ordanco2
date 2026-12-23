import React from 'react';
import { Platform, View } from 'react-native';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';

// VoiceOver announces a tab bar; TalkBack a tab list.
const tabRole = Platform.OS === 'ios' ? 'tabbar' : 'tablist';

/**
 * The surface of the app's own tab bar, used where the system bar is not: Android, and iPad layouts without the
 * sidebar. It is plain LiquidGlass material (a live blur or translucent surface on Android, the native glass or its
 * fallback on iOS), with no light effects or shadow of its own.
 */
export function DockSurface({ children, style, radius }) {
  const { color, highContrast } = useFolioTheme();
  return (
    <View collapsable={false} accessible={false} accessibilityRole={tabRole}
      style={[style, { borderRadius: radius, borderCurve: 'continuous' }, highContrast && { borderWidth: 1, borderColor: color.faint }]}>
      <GlassSurface role="floating" radius={radius}>{children}</GlassSurface>
    </View>
  );
}
