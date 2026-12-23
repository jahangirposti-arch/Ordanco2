import React, { useLayoutEffect, useRef } from 'react';
import { I18nManager } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AmbientLight } from '../components/AmbientLight.js';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, spacing, springs } from '../theme/tokens.js';

const fade = { duration: durations.base, easing: curves.easeOut };

/** Keep the tab's content mounted so its scroll position and local state survive navigation. */
/** `glow` is the track whose cover lights the top of this tab (Ondarco's ambient light). */
export function TabScene({ active, departing, direction, glow, children }) {
  const { color, styles, reduceMotion, screenReaderEnabled } = useFolioTheme();
  const animate = !reduceMotion && !screenReaderEnabled;
  const offset = direction * (I18nManager.isRTL ? -1 : 1) * spacing.sm;
  const initiallyVisible = active && (!direction || !animate);
  const wasActive = useRef(initiallyVisible);
  const opacity = useSharedValue(initiallyVisible ? 1 : 0);
  const position = useSharedValue(0);

  useLayoutEffect(() => {
    if (!animate || (!active && !departing)) {
      opacity.set(active ? 1 : 0);
      position.set(0);
    } else if (active) {
      if (!wasActive.current) position.set(current => current === 0 ? offset : current);
      opacity.set(withTiming(1, fade));
      position.set(withSpring(0, { ...springs.settle, duration: durations.emphasis }));
    } else {
      opacity.set(withTiming(0, fade));
      position.set(withTiming(-offset, fade));
    }
    wasActive.current = active;
  }, [active, animate, departing, offset, opacity, position]);

  const movement = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateX: position.get() }] }));
  return (
    <Animated.View pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[styles.tabLayer, { backgroundColor: color.paper, zIndex: active ? 1 : departing ? 0 : -1 }, movement]}>
      {glow ? <AmbientLight track={glow} fixed height={420} /> : null}
      {children}
    </Animated.View>
  );
}
