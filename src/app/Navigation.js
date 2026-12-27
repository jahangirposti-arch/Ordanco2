import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GlideIcon } from '../components/glide.js';
import { selection } from '../components/haptics.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { curves, durations, motion, spacing, springs } from '../theme/tokens.js';
import { brandMark as mark, brandWordmark as wordmark } from './brandAssets.js';
import { appName } from './branding.js';
import { DockSurface } from './DockSurface.js';
import { TabSelection, following, leading, raised, useTabLens } from './TabLens.js';
import { tabs } from './tabList.js';

/** The tabs that share the pill of the app's own bar: Buscar is a circle beside them. */
export const pillTabs = tabs.filter(item => item.id !== 'search');
const searchTab = tabs.find(item => item.id === 'search');

export { tabs };

const tabSpring = { ...springs.snap, duration: durations.emphasis };
// What an icon does when it is chosen, and a round button when it is let go.
const hopping = { duration: 420, dampingRatio: .48 };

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

/** Where an icon of the pill is while this closes into the tab at `home`: how far from its place, and what is left of it. */
function gathered(index, count, { home, pitch, closed, wobble }) {
  'worklet';
  const at = closed.get();
  // The one that stays takes the others in, and it shows.
  if (index === home) return { x: 0, scale: 1 + at * (1 - at) * .6, opacity: 1 };
  const far = Math.abs(index - home);
  // The farthest sets off first and is the last to come back.
  const late = (Math.max(home, count - 1 - home) - far) * .14;
  const on = Math.min(1, Math.max(0, (at - late) / .76));
  return { x: (home - index) * (pitch * on + wobble.get() * 10), scale: 1 - on * .7, opacity: 1 - Math.min(1, Math.max(0, (on - .4) / .5)) };
}

/**
 * The icon of a tab: solid, and in the accent when it is the open one, which it becomes with a small hop. Where there is a
 * `lens` it is this that lights it, and makes it larger as it goes over it, whether it is sent or dragged; and with `gather`
 * the icons go into the open one as the pill closes, and come out of it again. Under a lens that is glass each icon is two:
 * the plain one below it (`part` "under") and the lit one over it ("over"), which is never seen through the glass.
 */
function DockIcon({ symbol, selected, pressed, size, index = 0, count = 1, lens = null, gather = undefined, part = undefined }) {
  const { color, reduceMotion } = useFolioTheme();
  const selectedBefore = useRef(selected);
  const hop = useSharedValue(1);
  useEffect(() => {
    const becameSelected = selected && !selectedBefore.current;
    selectedBefore.current = selected;
    if (reduceMotion) hop.set(1);
    else if (becameSelected) hop.set(withSequence(withTiming(.8, { duration: durations.press, easing: curves.easeOut }), withSpring(1, hopping)));
    else if (!selected) hop.set(withSpring(1, tabSpring));
  }, [hop, reduceMotion, selected]);
  const direction = I18nManager.isRTL ? -1 : 1;
  // How much of the lens is over it, from 0 to 1.
  const lit = useDerivedValue(() => {
    if (!lens) return Number(selected);
    const head = lens.position.get();
    const tail = lens.tail.get();
    const off = Math.max(Math.min(head, tail) - index, index - Math.max(head, tail), 0);
    return Math.min(1, Math.max(0, lens.present.get())) * Math.max(0, 1 - off * 1.5);
  });
  const moved = useAnimatedStyle(() => {
    const loupe = lens ? lit.get() * raised(lens) * .18 : 0;
    const { x, scale, opacity } = gather ? gathered(index, count, gather) : { x: 0, scale: 1, opacity: 1 };
    return { opacity, transform: [{ translateX: direction * x }, { scale: hop.get() * scale * (1 + loupe) }] };
  });
  // One is whole before the other goes, so that the icon is never pale on the way.
  const inkStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, 2 - lit.get() * 2) }));
  const accentStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, lit.get() * 2) }));
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, transform: [{ scale: pressed && !reduceMotion ? .92 : 1 }],
        transitionProperty: 'transform', transitionDuration: reduceMotion ? 0 : durations.press, transitionTimingFunction: motion.cssEaseOut }}>
      <Animated.View style={[ui.iconLayer, moved]}>
        {lens ? <>
          {part === 'over' ? null : <Animated.View style={[ui.iconLayer, inkStyle]}><GlideIcon name={symbol} size={size} color={color.ink} /></Animated.View>}
          {part === 'under' ? null : <Animated.View style={[ui.iconLayer, accentStyle]}><GlideIcon name={symbol} size={size} color={color.accent} /></Animated.View>}
        </> : <GlideIcon name={symbol} size={size} color={selected ? color.accent : color.ink} />}
      </Animated.View>
    </Animated.View>
  );
}

/** How big the icons of the dock are: they stand without a name. */
export const tabIcon = { full: 27, compact: 24, large: 31 };

/** What says the name of an icon that stands alone: to a screen reader and, held down with large text, on the iPhone's screen. */
const named = label => ({ accessibilityLabel: label, accessibilityShowsLargeContentViewer: true, accessibilityLargeContentTitle: label });

/**
 * The tabs: all four with their names in the sidebar, and only the icons of those in the pill in the bar, which has Buscar
 * beside it (TabBar). `icon` is the size of these. In the pill there is a `lens` over the open one (useTabLens), which can be
 * dragged from tab to tab. In the dock that folds, `gather` says how the pill closes: into which tab (`home`, the open one or,
 * in Buscar, the one that is the way back), how far (`closed`), what is still swinging (`wobble`) and how wide each tab is
 * (`pitch`); the lens is then over all of this, with the icons it lights (LitTabs).
 */
export const Navigation = React.memo(function Navigation({ tab, onSelect, side = false, compact = false, icon = tabIcon.full, lens = undefined, gather = undefined }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const showIndicator = Boolean(lens) && !side && !reduceMotion;
  const items = side ? tabs : pillTabs;
  const count = items.length;
  const apart = !items.some(item => item.id === tab);
  const trackWidth = useSharedValue(0);
  const start = useSharedValue(0);
  const hovered = useSharedValue(0);

  const select = useCallback(next => {
    const item = items[next];
    if (item) onSelect(item.id);
  }, [items, onSelect]);

  // Drag the lens across the bar to change tab. Vertical drags and taps are left to the tabs themselves.
  const drag = useMemo(() => {
    const direction = I18nManager.isRTL ? -1 : 1;
    return Gesture.Pan().enabled(showIndicator && !apart).activeOffsetX([-10, 10]).failOffsetY([-16, 16])
      .onStart(() => {
        start.set(lens.position.get());
        hovered.set(Math.round(lens.position.get()));
        lens.lift.set(withSpring(1, springs.press));
      })
      .onUpdate(event => {
        const width = trackWidth.get() / count;
        if (!width) return;
        const raw = start.get() + direction * event.translationX / width;
        // Past either end the lens resists, like glass pulled against its frame.
        const held = raw < 0 ? raw * .3 : raw > count - 1 ? count - 1 + (raw - count + 1) * .3 : raw;
        lens.position.set(held);
        lens.tail.set(held);
        lens.stretch.set(Math.min(1, Math.abs(event.velocityX) / 2400));
        const over = Math.round(Math.max(0, Math.min(count - 1, raw)));
        if (over !== hovered.get()) {
          hovered.set(over);
          scheduleOnRN(selection);
        }
      })
      .onEnd(event => {
        const width = trackWidth.get() / count;
        const speed = width ? direction * event.velocityX / width : 0;
        const target = Math.round(Math.max(0, Math.min(count - 1, lens.position.get() + speed * .06)));
        lens.dropped.set(target);
        // It goes on at the speed of the finger.
        lens.position.set(withSpring(target, { ...leading, velocity: speed }));
        lens.tail.set(withSpring(target, following));
        scheduleOnRN(select, target);
      })
      .onFinalize(() => {
        lens.lift.set(withSpring(0, following));
        lens.press.set(withSpring(0, tabSpring));
        lens.stretch.set(withSpring(0, tabSpring));
      });
  }, [apart, count, hovered, lens, select, showIndicator, start, trackWidth]);
  const over = showIndicator ? lens : null;

  const bar = (
    <View collapsable={false} accessibilityRole={side ? 'tablist' : undefined} style={side ? styles.sidebarTabs : styles.nav}
      onLayout={showIndicator ? event => trackWidth.set(event.nativeEvent.layout.width - spacing.xs * 2) : undefined}>
      {showIndicator && !gather ? <TabSelection lens={lens} count={count} /> : null}
      {items.map((item, at) => {
        const selected = tab === item.id;
        return (
          <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected }} {...named(item.label)}
            style={({ pressed }) => [side ? styles.sidebarTab : styles.tab, compact && styles.tabCompact,
              selected && !showIndicator && (side ? styles.sidebarTabSelected : styles.activeTab), pressed && (side || reduceMotion) && styles.pressed]}
            onPressIn={showIndicator && selected ? () => lens.press.set(withSpring(1, springs.press)) : undefined}
            // Whatever tab is open by the time the finger leaves.
            onPressOut={showIndicator ? () => lens.press.set(withSpring(0, tabSpring)) : undefined}
            onPress={() => onSelect(item.id)}>
            {({ pressed }) => (side ? <>
              <Feather accessible={false} name={item.icon} size={21} color={selected ? color.accent : color.ink} />
              <Text style={[styles.sidebarLabel, selected && styles.sidebarLabelSelected]}>{item.label}</Text>
            </> : <DockIcon symbol={item.symbol} selected={selected} pressed={pressed} size={icon} index={at} count={count} lens={over} gather={gather} part={gather ? 'under' : undefined} />)}
          </Pressable>
        );
      })}
    </View>
  );
  return showIndicator ? <GestureDetector gesture={drag}>{bar}</GestureDetector> : bar;
});

/** The icons that the lens of the dock lights, over its glass and in the places of those of Navigation, which are below it. */
export function LitTabs({ tab, lens, gather }) {
  const { styles } = useFolioTheme();
  return (
    <View style={styles.nav}>
      {pillTabs.map((item, at) => <View key={item.id} style={styles.tab}>
        <DockIcon symbol={item.symbol} selected={tab === item.id} pressed={false} size={tabIcon.full} index={at} count={pillTabs.length} lens={lens} gather={gather} part="over" />
      </View>)}
    </View>
  );
}

/**
 * One tab on its own, as a round button that fills what holds it: Buscar, or the way back from it. With `hold`, a shared value,
 * what holds it answers the finger: it swells while it is pressed (1) and springs back (0). `iconStyle` moves its icon.
 */
export function TabCircle({ symbol, label, selected = false, role = 'button', size = tabIcon.full, hold = undefined, iconStyle = undefined, onPress }) {
  const { styles, reduceMotion } = useFolioTheme();
  const swells = Boolean(hold) && !reduceMotion;
  return (
    <Pressable accessibilityRole={role} {...named(label)} accessibilityState={{ selected }} onPress={onPress}
      onPressIn={swells ? () => hold.set(withSpring(1, springs.press)) : undefined} onPressOut={swells ? () => hold.set(withSpring(0, hopping)) : undefined}
      style={({ pressed }) => [StyleSheet.absoluteFill, ui.center, pressed && !swells && styles.pressed]}>
      <Animated.View pointerEvents="none" style={iconStyle}><DockIcon symbol={symbol} selected={selected} pressed={false} size={size} /></Animated.View>
    </Pressable>
  );
}

/** Buscar, as the circle beside the pill. When it is its field that is folded into it, `onField` brings this back. */
export function SearchCircle({ selected, size, hold = undefined, iconStyle = undefined, onSelect, onField = undefined }) {
  return <TabCircle role={onField ? 'button' : 'tab'} symbol={searchTab.symbol} label={onField ? 'Mostrar el buscador' : searchTab.label} selected={selected}
    size={size} hold={hold} iconStyle={iconStyle} onPress={onField ?? (() => onSelect(searchTab.id))} />;
}

/** How tall the bar is: the tabs and what surrounds them (see styles.nav and styles.tab). */
export const barHeight = { full: 58, compact: 52 };

/** The app's own bottom bar: a pill with the tabs and, beside it, Buscar. With large text their icons are larger. */
export function TabBar({ tab, onSelect, compact, largeText, style }) {
  const { color, highContrast } = useFolioTheme();
  const size = compact ? barHeight.compact : barHeight.full;
  const icon = largeText ? tabIcon.large : compact ? tabIcon.compact : tabIcon.full;
  const place = pillTabs.findIndex(item => item.id === tab);
  const lens = useTabLens(Math.max(0, place), place < 0);
  return (
    <View style={[ui.bar, style]}>
      <DockSurface radius={31} style={ui.pill}><Navigation tab={tab} onSelect={onSelect} compact={compact} icon={icon} lens={lens} /></DockSurface>
      <View style={[{ width: size, height: size, borderRadius: size / 2 }, highContrast && { borderWidth: 1, borderColor: color.faint }]}>
        <GlassSurface role="floating" radius={size / 2} style={StyleSheet.absoluteFill}><SearchCircle selected={tab === searchTab.id} size={icon} onSelect={onSelect} /></GlassSurface>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  iconLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pill: { flex: 1 },
});
