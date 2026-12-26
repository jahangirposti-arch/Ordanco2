import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GlideIcon } from '../components/glide.js';
import { selection } from '../components/haptics.js';
import { GlassSurface, NATIVE_GLASS, useFolioTheme } from '../theme/appearance.js';
import { alpha, curves, durations, motion, spacing, springs } from '../theme/tokens.js';
import { brandMark as mark, brandWordmark as wordmark } from './brandAssets.js';
import { appName } from './branding.js';
import { DockSurface } from './DockSurface.js';
import { tabs } from './tabList.js';

/** The tabs that share the pill of the app's own bar: Buscar is a circle beside them. */
export const pillTabs = tabs.filter(item => item.id !== 'search');
const searchTab = tabs.find(item => item.id === 'search');

export { tabs };

const tabSpring = { ...springs.snap, duration: durations.emphasis };

/** The Ondarco lockup: the mark and the wordmark, both drawn from the logo and set in the ink of the theme. */
export function Brand({ markOnly = false }) {
  const { color, styles } = useFolioTheme();
  return (
    <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel={appName}>
      <Image accessible={false} source={mark} tintColor={color.ink} style={styles.brandMark} />
      {markOnly ? null : <Image accessible={false} source={wordmark} tintColor={color.ink} contentFit="contain" style={styles.wordmarkImage} />}
    </View>
  );
}

/**
 * The selected tab's lens, as on iOS 26's Liquid Glass tab bar. It travels between tabs with a liquid squash and
 * stretch, and it can be dragged: under the finger it swells and brightens like a drop of glass, stretches with
 * the speed of the drag, overshoots a little past the ends, and settles on the tab where it is released.
 * `position` is in tabs (0 = first); `lens` and `stretch` run from 0 to 1. While the open tab is Buscar, which is not in
 * the pill, it is not `shown`.
 */
function TabSelection({ position, lens, stretch, count, trackWidth, shown }) {
  const { styles, color } = useFolioTheme();
  const direction = I18nManager.isRTL ? -1 : 1;
  const slide = useAnimatedStyle(() => ({
    // One tab is exactly one lens wide, including immediately after the device rotates.
    transform: [
      { translateX: `${direction * position.get() * 100}%` },
      { scaleX: 1 + lens.get() * .06 + stretch.get() * .22 },
      { scaleY: 1 + lens.get() * .12 - stretch.get() * .1 },
    ],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: lens.get() * .75 }));
  const fill = NATIVE_GLASS ? { borderWidth: 0, backgroundColor: alpha(color.ink, .08) } : { borderColor: alpha(color.ink, .1) };
  return (
    <View pointerEvents="none" style={styles.tabSelectionTrack} onLayout={event => trackWidth.set(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.tabSelectionPill, { width: `${100 / count}%`, ...fill, opacity: shown ? 1 : 0 }, slide]}>
        {NATIVE_GLASS ? null : <>
          <LinearGradient colors={[alpha(color.ink, .14), alpha(color.ink, .08), alpha(color.ink, .05)]}
            locations={[0, .52, 1]} style={StyleSheet.absoluteFill} />
          <Animated.View style={[StyleSheet.absoluteFill, ui.lensGlow, { backgroundColor: color.glassHighlight, borderColor: color.glassHighlight }, glow]} />
        </>}
      </Animated.View>
    </View>
  );
}

/** The icon of a tab: solid, and in the accent when it is the open one, which it becomes with a small bounce. */
function DockIcon({ symbol, selected, pressed, size }) {
  const { color, reduceMotion } = useFolioTheme();
  const selectedBefore = useRef(selected);
  const bounce = useSharedValue(1);
  useEffect(() => {
    const becameSelected = selected && !selectedBefore.current;
    selectedBefore.current = selected;
    if (reduceMotion) bounce.set(1);
    else if (becameSelected) bounce.set(withSequence(
      withTiming(1.15, { duration: durations.press, easing: curves.easeOut }), withSpring(1, tabSpring),
    ));
    else if (!selected) bounce.set(withSpring(1, tabSpring));
  }, [bounce, reduceMotion, selected]);
  const scale = useAnimatedStyle(() => ({ transform: [{ scale: bounce.get() }] }));
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, transform: [{ scale: pressed && !reduceMotion ? .92 : 1 }],
        transitionProperty: 'transform', transitionDuration: reduceMotion ? 0 : durations.press, transitionTimingFunction: motion.cssEaseOut }}>
      <Animated.View style={[ui.iconLayer, scale]}><GlideIcon name={symbol} size={size} color={selected ? color.accent : color.ink} /></Animated.View>
    </Animated.View>
  );
}

/** How big the icons of the dock are: they stand without a name. */
export const tabIcon = { full: 27, compact: 24, large: 31 };

/** What says the name of an icon that stands alone: to a screen reader and, held down with large text, on the iPhone's screen. */
const named = label => ({ accessibilityLabel: label, accessibilityShowsLargeContentViewer: true, accessibilityLargeContentTitle: label });

/**
 * The tabs: all four with their names in the sidebar, and only the icons of those in the pill in the bar, which has Buscar
 * beside it (TabBar). `icon` is the size of these.
 */
export const Navigation = React.memo(function Navigation({ tab, onSelect, side = false, compact = false, icon = tabIcon.full }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const showIndicator = !side && !reduceMotion;
  const items = side ? tabs : pillTabs;
  const count = items.length;
  const place = items.findIndex(item => item.id === tab);
  const apart = place < 0;
  const index = Math.max(0, place);
  const position = useSharedValue(index);
  const lens = useSharedValue(0);
  const stretch = useSharedValue(0);
  const trackWidth = useSharedValue(0);
  const start = useSharedValue(index);
  const hovered = useSharedValue(index);
  const dropped = useSharedValue(-1);
  const shownIndex = useRef(index);

  // A tap (or any other change of tab) sends the lens over with a liquid squash and stretch.
  useEffect(() => {
    if (shownIndex.current === index) return;
    shownIndex.current = index;
    if (dropped.get() === index) { dropped.set(-1); return; }
    position.set(withSpring(index, tabSpring));
    stretch.set(withSequence(withTiming(1, { duration: durations.press, easing: curves.easeOut }), withSpring(0, tabSpring)));
  }, [dropped, index, position, stretch]);

  const select = useCallback(next => {
    const item = items[next];
    if (item) onSelect(item.id);
  }, [items, onSelect]);

  // Drag the lens across the bar to change tab. Vertical drags and taps are left to the tabs themselves.
  const drag = useMemo(() => {
    const direction = I18nManager.isRTL ? -1 : 1;
    return Gesture.Pan().enabled(showIndicator && !apart).activeOffsetX([-10, 10]).failOffsetY([-16, 16])
      .onStart(() => {
        cancelAnimation(position);
        start.set(position.get());
        hovered.set(Math.round(position.get()));
        lens.set(withSpring(1, springs.press));
      })
      .onUpdate(event => {
        const width = trackWidth.get() / count;
        if (!width) return;
        const raw = start.get() + direction * event.translationX / width;
        // Past either end the lens resists, like glass pulled against its frame.
        position.set(raw < 0 ? raw * .3 : raw > count - 1 ? count - 1 + (raw - count + 1) * .3 : raw);
        stretch.set(Math.min(1, Math.abs(event.velocityX) / 2400));
        const over = Math.round(Math.max(0, Math.min(count - 1, raw)));
        if (over !== hovered.get()) {
          hovered.set(over);
          scheduleOnRN(selection);
        }
      })
      .onEnd(event => {
        const width = trackWidth.get() / count;
        const projected = width ? position.get() + direction * event.velocityX * .06 / width : position.get();
        const target = Math.round(Math.max(0, Math.min(count - 1, projected)));
        dropped.set(target);
        position.set(withSpring(target, tabSpring));
        scheduleOnRN(select, target);
      })
      .onFinalize(() => {
        lens.set(withSpring(0, tabSpring));
        stretch.set(withSpring(0, tabSpring));
      });
  }, [apart, count, dropped, hovered, lens, position, select, showIndicator, start, stretch, trackWidth]);

  const bar = (
    <View collapsable={false} accessibilityRole={side ? 'tablist' : undefined} style={side ? styles.sidebarTabs : styles.nav}>
      {showIndicator ? <TabSelection position={position} lens={lens} stretch={stretch} count={count} trackWidth={trackWidth} shown={!apart} /> : null}
      {items.map(item => {
        const selected = tab === item.id;
        return (
          <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected }} {...named(item.label)}
            style={({ pressed }) => [side ? styles.sidebarTab : styles.tab, compact && styles.tabCompact,
              selected && !showIndicator && (side ? styles.sidebarTabSelected : styles.activeTab), pressed && (side || reduceMotion) && styles.pressed]}
            onPress={() => onSelect(item.id)}>
            {({ pressed }) => (side ? <>
              <Feather accessible={false} name={item.icon} size={21} color={selected ? color.accent : color.ink} />
              <Text style={[styles.sidebarLabel, selected && styles.sidebarLabelSelected]}>{item.label}</Text>
            </> : <DockIcon symbol={item.symbol} selected={selected} pressed={pressed} size={icon} />)}
          </Pressable>
        );
      })}
    </View>
  );
  return showIndicator ? <GestureDetector gesture={drag}>{bar}</GestureDetector> : bar;
});

/** One tab on its own, as a round button that fills what holds it: Buscar, or the way back from it. */
export function TabCircle({ symbol, label, selected = false, role = 'button', size = tabIcon.full, onPress }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole={role} {...named(label)} accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [StyleSheet.absoluteFill, ui.center, pressed && styles.pressed]}>
      <GlideIcon name={symbol} size={size} color={selected ? color.accent : color.ink} />
    </Pressable>
  );
}

/** Buscar, as the circle beside the pill. */
export function SearchCircle({ selected, size, onSelect }) {
  return <TabCircle role="tab" symbol={searchTab.symbol} label={searchTab.label} selected={selected} size={size} onPress={() => onSelect(searchTab.id)} />;
}

/** How tall the bar is: the tabs and what surrounds them (see styles.nav and styles.tab). */
export const barHeight = { full: 58, compact: 52 };

/** The app's own bottom bar: a pill with the tabs and, beside it, Buscar. With large text their icons are larger. */
export function TabBar({ tab, onSelect, compact, largeText, style }) {
  const { color, highContrast } = useFolioTheme();
  const size = compact ? barHeight.compact : barHeight.full;
  const icon = largeText ? tabIcon.large : compact ? tabIcon.compact : tabIcon.full;
  return (
    <View style={[ui.bar, style]}>
      <DockSurface radius={31} style={ui.pill}><Navigation tab={tab} onSelect={onSelect} compact={compact} icon={icon} /></DockSurface>
      <View style={[{ width: size, height: size, borderRadius: size / 2 }, highContrast && { borderWidth: 1, borderColor: color.faint }]}>
        <GlassSurface role="floating" radius={size / 2} style={StyleSheet.absoluteFill}><SearchCircle selected={tab === searchTab.id} size={icon} onSelect={onSelect} /></GlassSurface>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  lensGlow: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  iconLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pill: { flex: 1 },
});
