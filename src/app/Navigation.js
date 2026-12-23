import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GlassButton, IconButton } from '../components/Controls.js';
import { GlideIcon, glide } from '../components/glide.js';
import { selection } from '../components/haptics.js';
import { NATIVE_GLASS, useFolioTheme } from '../theme/appearance.js';
import { alpha, curves, durations, motion, springs } from '../theme/tokens.js';
import { brandMark as mark, brandWordmark as wordmark } from './brandAssets.js';
import { appName } from './branding.js';
import { DockSurface } from './DockSurface.js';

export const tabs = [
  { id: 'discover', label: 'Inicio', icon: 'home', symbol: 'home' },
  { id: 'library', label: 'Biblioteca', icon: 'layers', symbol: 'albums' },
  { id: 'profile', label: 'Perfil', icon: 'user', symbol: 'person' },
  { id: 'search', label: 'Buscar', icon: 'search', symbol: 'search' },
];

/** The SF Symbols of the tabs on iOS. */
export const tabSymbols = {
  discover: ['house', 'house.fill'],
  library: ['square.stack', 'square.stack.fill'],
  profile: ['person.crop.circle', 'person.crop.circle.fill'],
  search: ['magnifyingglass', 'magnifyingglass'],
};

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

/** `glass` makes it a round glass button, for headers that float over the content. */
export function ThemeToggle({ onChange, disabled, glass = false }) {
  const { color, scheme } = useFolioTheme();
  const isLight = scheme === 'light';
  const props = { icon: isLight ? 'moon' : 'sun', label: isLight ? 'Activar modo oscuro' : 'Activar modo claro', iconSize: 20, disabled,
    onPress: () => onChange(isLight ? 'dark' : 'light') };
  return glass ? <GlassButton {...props} /> : <IconButton {...props} tint={color.soft} />;
}

/**
 * The selected tab's lens, as on iOS 26's Liquid Glass tab bar. It travels between tabs with a liquid squash and
 * stretch, and it can be dragged: under the finger it swells and brightens like a drop of glass, stretches with
 * the speed of the drag, overshoots a little past the ends, and settles on the tab where it is released.
 * `position` is in tabs (0 = first); `lens` and `stretch` run from 0 to 1.
 */
function TabSelection({ position, lens, stretch, count, trackWidth }) {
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
      <Animated.View style={[styles.tabSelectionPill, { width: `${100 / count}%`, ...fill }, slide]}>
        {NATIVE_GLASS ? null : <>
          <LinearGradient colors={[alpha(color.ink, .14), alpha(color.ink, .08), alpha(color.ink, .05)]}
            locations={[0, .52, 1]} style={StyleSheet.absoluteFill} />
          <Animated.View style={[StyleSheet.absoluteFill, ui.lensGlow, { backgroundColor: color.glassHighlight, borderColor: color.glassHighlight }, glow]} />
        </>}
      </Animated.View>
    </View>
  );
}

function DockIcon({ symbol, selected, pressed, size }) {
  const { color, reduceMotion } = useFolioTheme();
  const selectedBefore = useRef(selected);
  const blend = useSharedValue(selected ? 1 : 0);
  const bounce = useSharedValue(1);
  useEffect(() => {
    const becameSelected = selected && !selectedBefore.current;
    selectedBefore.current = selected;
    const target = selected ? 1 : 0;
    blend.set(reduceMotion ? target : withTiming(target, { duration: durations.fast, easing: curves.easeOut }));
    if (reduceMotion) bounce.set(1);
    else if (becameSelected) bounce.set(withSequence(
      withTiming(1.15, { duration: durations.press, easing: curves.easeOut }), withSpring(1, tabSpring),
    ));
    else if (!selected) bounce.set(withSpring(1, tabSpring));
  }, [blend, bounce, reduceMotion, selected]);
  const scale = useAnimatedStyle(() => ({ transform: [{ scale: bounce.get() }] }));
  const outline = useAnimatedStyle(() => ({ opacity: 1 - blend.get(), transform: [{ scale: 1 - .08 * blend.get() }] }));
  const filled = useAnimatedStyle(() => ({ opacity: blend.get(), transform: [{ scale: .88 + .12 * blend.get() }] }));
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, transform: [{ scale: pressed && !reduceMotion ? .92 : 1 }],
        transitionProperty: 'transform', transitionDuration: reduceMotion ? 0 : durations.press, transitionTimingFunction: motion.cssEaseOut }}>
      <Animated.View style={[StyleSheet.absoluteFill, scale]}>
        <Animated.View style={[ui.iconLayer, outline]}><GlideIcon name={`${symbol}-outline`} size={size} color={color.ink} /></Animated.View>
        <Animated.View style={[ui.iconLayer, filled]}><GlideIcon name={symbol} size={size} color={color.accent} /></Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

export const Navigation = React.memo(function Navigation({ tab, onSelect, side = false, compact = false, largeText = false }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const stacked = largeText && !side;
  const showIndicator = !side && !stacked && !reduceMotion;
  const count = tabs.length;
  const index = Math.max(0, tabs.findIndex(item => item.id === tab));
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
    const item = tabs[next];
    if (item) onSelect(item.id);
  }, [onSelect]);

  // Drag the lens across the bar to change tab. Vertical drags and taps are left to the tabs themselves.
  const drag = useMemo(() => {
    const direction = I18nManager.isRTL ? -1 : 1;
    return Gesture.Pan().enabled(showIndicator).activeOffsetX([-10, 10]).failOffsetY([-16, 16])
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
  }, [count, dropped, hovered, lens, position, select, showIndicator, start, stretch, trackWidth]);

  const bar = (
    <View collapsable={false} accessibilityRole={side ? 'tablist' : undefined} style={[side ? styles.sidebarTabs : styles.nav, stacked && styles.navStacked]}>
      {showIndicator ? <TabSelection position={position} lens={lens} stretch={stretch} count={count} trackWidth={trackWidth} /> : null}
      {tabs.map(item => {
        const selected = tab === item.id;
        return (
          <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={item.label}
            style={({ pressed }) => [side ? styles.sidebarTab : styles.tab, compact && styles.tabCompact, stacked && styles.tabStacked,
              selected && !showIndicator && (side ? styles.sidebarTabSelected : styles.activeTab), pressed && (side || reduceMotion) && styles.pressed]}
            onPress={() => onSelect(item.id)}>
            {({ pressed }) => <>
              {side ? <Feather accessible={false} name={item.icon} size={21} color={selected ? color.accent : color.ink} />
                : Platform.OS === 'ios' ? <Image accessible={false} source={`sf:${tabSymbols[item.id][selected ? 1 : 0]}`}
                  tintColor={selected ? color.accent : color.ink} contentFit="contain" style={ui.compactSymbol} />
                  : <DockIcon symbol={item.symbol} selected={selected} pressed={pressed} size={compact ? 18 : 22} />}
              <Animated.Text style={[styles.tabLabel, side && styles.sidebarLabel, selected && styles.tabLabelSelected, !side && glide]}>{item.label}</Animated.Text>
            </>}
          </Pressable>
        );
      })}
    </View>
  );
  return showIndicator ? <GestureDetector gesture={drag}>{bar}</GestureDetector> : bar;
});

/** The app's own bottom bar: one pill with every tab, Search included. */
export function TabBar({ tab, onSelect, compact, largeText, style }) {
  return (
    <DockSurface radius={largeText ? 24 : 31} style={style}>
      <Navigation tab={tab} onSelect={onSelect} compact={compact} largeText={largeText} />
    </DockSurface>
  );
}

const ui = StyleSheet.create({
  compactSymbol: { width: 24, height: 24 },
  lensGlow: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  iconLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
