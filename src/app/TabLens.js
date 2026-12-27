import React, { useEffect, useMemo, useRef } from 'react';
import { I18nManager, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { CrystalLens, useFolioTheme } from '../theme/appearance.js';
import { corner, curves, durations, spacing } from '../theme/tokens.js';

// The lens is a drop: the side that leads gets there first, and the one that follows takes its time.
export const leading = { duration: 300, dampingRatio: .8 };
export const following = { duration: 460, dampingRatio: .92 };
const appearing = { duration: 360, dampingRatio: .78 };

/**
 * The lens of the open tab, in shared values. `position` and `tail` are its two sides, in tabs (0 = first): it travels like a
 * drop, one side sets off, it reaches from tab to tab and the other side catches up. `lift` is how far it is raised from the
 * bar, as it is while it travels or is dragged, `press` the same under a finger that has not moved, and `stretch` the pull of
 * a fast drag, all from 0 to 1. It is not `present` while the open tab is Buscar (`apart`), which is not in the pill. `dropped`
 * is the tab where a finger has left it, which it is already going to when the page changes.
 */
export function useTabLens(index, apart) {
  const position = useSharedValue(index);
  const tail = useSharedValue(index);
  const lift = useSharedValue(0);
  const press = useSharedValue(0);
  const stretch = useSharedValue(0);
  const present = useSharedValue(apart ? 0 : 1);
  const dropped = useSharedValue(-1);
  const shown = useRef(index);
  // A tap (or any other change of tab) sends it over: it rises, goes and settles.
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    const droppedAt = dropped.get();
    dropped.set(-1);
    if (droppedAt === index) return;
    position.set(withSpring(index, leading));
    tail.set(withSpring(index, following));
    lift.set(withSequence(withTiming(1, { duration: durations.fast, easing: curves.easeOut }), withSpring(0, following)));
  }, [dropped, index, lift, position, tail]);
  useEffect(() => { present.set(withSpring(apart ? 0 : 1, appearing)); }, [apart, present]);
  return useMemo(() => ({ position, tail, lift, press, stretch, present, dropped }), [dropped, lift, position, present, press, stretch, tail]);
}

/** How raised the lens is, whatever has raised it. */
export function raised(lens) {
  'worklet';
  return Math.max(lens.lift.get(), lens.press.get() * .7);
}

/**
 * The lens over the dock that folds. It is not in the pill but on top of it, and of its icons: raised, it is taller than the
 * bar, as the one of iOS 26, and out of the group of the dock its glass does not melt into the bar's. The pill closes into
 * the tab at `home`, and the lens shrinks into its icon: folded, there is none. `pitch` is how wide a tab is, `height` how
 * tall the pill is at each moment and `closed` how closed.
 */
export function TabLens({ lens, home, pitch, height, closed }) {
  // Its size and not its scale is what changes: so its ends are always round.
  const shape = useDerivedValue(() => {
    const at = closed.get();
    const tall = height.get();
    const reach = Math.abs(lens.position.get() - lens.tail.get());
    const up = raised(lens);
    const pull = lens.stretch.get();
    // It goes by shrinking and not by fading, which glass cannot do.
    const here = Math.max(0, lens.present.get()) * (1 - at);
    const still = tall - spacing.xs * 2;
    const own = spacing.xs + pitch * (home + .5);
    const middle = spacing.xs + pitch * ((lens.position.get() + lens.tail.get()) / 2 + .5);
    return {
      middle: middle + (tall / 2 - own) * at,
      width: (pitch + reach * pitch + up * 18 + pull * 16) * here,
      height: (still + up * 18 - Math.min(7, reach * 9) - pull * 6) * here,
    };
  });
  const frame = useAnimatedStyle(() => {
    const { middle, width, height: tall } = shape.get();
    // React Native turns `left` round in right-to-left layouts.
    return { left: middle - width / 2, top: (height.get() - tall) / 2, width, height: tall };
  });
  const rounded = useDerivedValue(() => shape.get().height / 2);
  const lift = useDerivedValue(() => Math.min(1, Math.max(0, raised(lens))));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, frame]}><CrystalLens radius={corner.xl} rounded={rounded} lift={lift} /></Animated.View>;
}

/** The lens inside a bar that never folds (TabBar), behind its icons. */
export function TabSelection({ lens, count }) {
  const { styles } = useFolioTheme();
  const direction = I18nManager.isRTL ? -1 : 1;
  const slide = useAnimatedStyle(() => {
    const reach = Math.abs(lens.position.get() - lens.tail.get());
    const up = raised(lens);
    return {
      opacity: Math.min(1, Math.max(0, lens.present.get())),
      // One tab is exactly one lens wide, including immediately after the device rotates.
      transform: [
        { translateX: `${direction * (lens.position.get() + lens.tail.get()) * 50}%` },
        { scaleX: 1 + reach + up * .06 + lens.stretch.get() * .22 },
        { scaleY: 1 + up * .08 - lens.stretch.get() * .1 - Math.min(.16, reach * .2) },
      ],
    };
  });
  return (
    <View pointerEvents="none" style={styles.tabSelectionTrack}>
      <Animated.View style={[styles.tabSelectionPill, { width: `${100 / count}%` }, slide]}><CrystalLens radius={corner.xl} lift={lens.lift} /></Animated.View>
    </View>
  );
}
