import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, touch } from '../theme/tokens.js';

/**
 * A passing notice over the dock: a text, or `{ text, action, onAction }` with a button such as "Deshacer".
 * @param {{ notice: string | { text: string, action: string, onAction: () => void } }} props
 */
function DockNotice({ notice }) {
  const { color, styles } = useFolioTheme();
  const { text, action, onAction } = typeof notice === 'string' ? { text: notice } : notice;
  const label = <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.dockNoticeText, ui.text]}>{text}</Text>;
  if (!action) return <View style={styles.dockNotice}>{label}</View>;
  return (
    <View style={[styles.dockNotice, ui.withAction]}>
      {label}
      <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={6} style={({ pressed }) => [ui.action, pressed && styles.pressed]}>
        <Text style={[styles.dockNoticeText, ui.actionText, { color: color.accent, borderColor: color.accent }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

/**
 * Where the notices come and go: always there, and empty without one. The last one stays while it fades and is then taken
 * away by a timer. It does not leave with an exit animation: one that is cut short, as when a song loads in a moment,
 * could leave the notice on the screen for good.
 */
export function NoticeHost({ notice }) {
  const { reduceMotion } = useFolioTheme();
  const [shown, setShown] = useState(notice || null);
  if (notice && notice !== shown) setShown(notice);
  const present = Boolean(notice);
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.set(reduceMotion ? Number(present) : withTiming(Number(present), { duration: durations.fast }));
    if (present) return undefined;
    const gone = setTimeout(() => setShown(null), reduceMotion ? 0 : durations.fast + 50);
    return () => clearTimeout(gone);
  }, [opacity, present, reduceMotion]);
  // It comes up from the dock, and goes back to it.
  const fading = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateY: reduceMotion ? 0 : (1 - opacity.get()) * 8 }] }));
  if (!shown) return null;
  return <Animated.View pointerEvents={present ? 'box-none' : 'none'} accessibilityElementsHidden={!present} style={fading}><DockNotice notice={shown} /></Animated.View>;
}

const ui = StyleSheet.create({
  withAction: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 0 },
  text: { flexShrink: 1 },
  action: { minHeight: touch.min, justifyContent: 'center' },
  actionText: { fontWeight: '800', borderBottomWidth: 1.5 },
});
