import React, { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHandlers } from '../app/useHandlers.js';
import { dismisses } from '../playback/playerCard.js';
import { GlassFill, InsideGlassContext, useFolioTheme, useGlassTier, useSeeingGlass } from '../theme/appearance.js';
import { curves, durations, springs } from '../theme/tokens.js';
import { useOver } from './overlaid.js';

// On a phone it floats at the foot of the screen, this far from its edges. In a window it is in the middle, and no wider than this.
const edge = 8;
const window = { from: 600, width: 440, tallest: .84 };
// The corners of the screen of a phone go round it.
const radius = { foot: 38, middle: 22 };
// How much of the screen it takes at most: the page it is about is still seen over it.
const tallest = .8;
// A bar with gestures is only a line over the page; one with keys has the foot of the screen for itself.
const keysFrom = 40;

/** @type {(() => void) | null} */
let dismiss = null;

/**
 * For something in the card that is about to open: where it is, in what the card holds. If that no longer fits, the card goes to it.
 * @type {import('react').Context<(top: number) => void>}
 */
export const CardReveal = createContext(_top => {});

/** Closes the card, if there is one open: the way back inside the player asks here first. */
export function closeCard() {
  if (!dismiss) return false;
  dismiss();
  return true;
}

/**
 * A card of glass that floats over the page, for something to read. It is as tall as what it holds and grows with it, and lets itself be
 * dragged down, from anywhere on it: a touch on the page or the way back do the same. It is drawn in the page and not in a window of its
 * own, as the menus are (GlassMenu.js), so that its glass has the page to bend.
 *
 * `children` is given a ref for what a screen reader starts from. `onClosed` is told once it is out of sight.
 * @param {{ label: string, onClosed: () => void, children: (first: import('react').RefObject<any>) => React.ReactNode }} props
 */
export function GlassCard({ label, onClosed, children }) {
  const { color, scheme, reduceMotion: still, highContrast } = useFolioTheme();
  const seeing = useSeeingGlass();
  const lens = useGlassTier() === 'lens';
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const middle = screen.width >= window.from;
  const width = middle ? window.width : screen.width - insets.left - insets.right - edge * 2;
  const foot = edge + (insets.bottom >= keysFrom ? insets.bottom : 0);
  const most = Math.round((screen.height - insets.top - (middle ? 0 : foot)) * (middle ? window.tallest : tallest));

  const open = useSharedValue(0);
  const pull = useSharedValue(0);
  const tall = useSharedValue(0);
  const start = useSharedValue(0);
  const offset = useSharedValue(0);
  const first = useRef(null);
  const scroll = useRef(/** @type {any} */ (null));
  const known = useRef(false);
  const wanted = useRef(/** @type {number | null} */ (null));
  const gone = useRef(false);
  const [away, setAway] = useState(false);
  useOver(!away);
  const [cut, setCut] = useState(false);

  const { leave, measure, reveal } = useHandlers({
    reveal: top => { wanted.current = top; },
    leave: () => {
      if (gone.current) return;
      gone.current = true;
      // The page answers again from this moment, and not once the card has gone.
      setAway(true);
      dismiss = null;
      open.set(withTiming(0, { duration: middle || still ? durations.fast : durations.emphasis, easing: curves.easeOut }, () => { scheduleOnRN(onClosed); }));
    },
    // It comes once it knows how tall it is. What arrives later (who made a song takes a moment) makes room for itself.
    measure: (_width, height) => {
      const next = Math.min(Math.ceil(height), most);
      setCut(height > most + 1);
      if (known.current) {
        tall.set(still ? next : withTiming(next, { duration: durations.emphasis, easing: curves.easeOut }));
        const top = wanted.current;
        wanted.current = null;
        if (top !== null && height > most) scroll.current?.scrollTo?.({ y: Math.max(0, Math.min(top, height - most)), animated: !still });
        return;
      }
      known.current = true;
      tall.set(next);
      open.set(still ? withTiming(1, { duration: durations.fast }) : withSpring(1, springs.panel));
    },
  });

  useEffect(() => {
    dismiss = leave;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    const focus = setTimeout(() => { if (first.current) AccessibilityInfo.sendAccessibilityEvent?.(first.current, 'focus'); }, 360);
    return () => {
      back.remove();
      clearTimeout(focus);
      if (dismiss === leave) dismiss = null;
    };
  }, [leave]);

  // What goes on under its edge says so.
  useEffect(() => {
    if (!cut) return undefined;
    const settled = setTimeout(() => scroll.current?.flashScrollIndicators?.(), 460);
    return () => clearTimeout(settled);
  }, [cut]);

  const onScroll = useAnimatedScrollHandler(event => { offset.set(event.contentOffset.y); });
  const list = useMemo(() => Gesture.Native(), []);
  // What it holds is scrolled first, and the card follows the finger once that is at its top.
  const drag = useMemo(() => Gesture.Pan().enabled(!middle).maxPointers(1).activeOffsetY(10).failOffsetX([-24, 24]).simultaneousWithExternalGesture(list)
    .onStart(event => {
      start.set(event.translationY + Math.max(0, offset.get()) - pull.get());
      cancelAnimation(pull);
    })
    .onUpdate(event => { pull.set(Math.max(0, event.translationY - start.get())); })
    .onEnd((event, completed) => {
      if (completed && dismisses(pull.get(), event.velocityY, tall.get())) scheduleOnRN(leave);
      else pull.set(withSpring(0, { ...springs.settle, velocity: event.velocityY }));
    }), [leave, list, middle, offset, pull, start, tall]);

  const shade = useAnimatedStyle(() => ({ opacity: Math.min(1, open.get()) * (1 - Math.min(1, pull.get() / Math.max(1, tall.get()))) }));
  // Where the glass looks at the screen by itself the card only moves, and what fades is what it holds (useSeeingGlass).
  const shown = useDerivedValue(() => (middle || still ? interpolate(open.get(), [0, .6], [0, 1], 'clamp') : open.get() > 0 ? 1 : 0));
  const held = useAnimatedStyle(() => ({ opacity: seeing ? shown.get() : 1 }));
  const place = useAnimatedStyle(() => {
    const at = open.get();
    return {
      opacity: seeing ? 1 : shown.get(),
      transform: still ? [] : middle ? [{ scale: interpolate(at, [0, 1], [.94, 1]) }] : [{ translateY: (1 - at) * (tall.get() + foot + 24) + pull.get() }],
    };
  });
  // Apart from the rest, which changes all the time: a new height lays the card out again.
  const sized = useAnimatedStyle(() => ({ height: tall.get() }));
  const corners = middle ? radius.middle : radius.foot;

  return (
    <View pointerEvents={away ? 'none' : 'auto'} style={ui.over} accessibilityViewIsModal={!away} onAccessibilityEscape={leave}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: scheme === 'light' ? 'rgba(8, 24, 23, .3)' : 'rgba(0, 0, 0, .5)' }, shade]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Cerrar: ${label}`} tabIndex={-1} style={StyleSheet.absoluteFill} onPress={leave} />
      </Animated.View>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, middle ? ui.middle : [ui.foot, { paddingBottom: foot }]]}>
        <GestureDetector gesture={drag}>
          <Animated.View collapsable={false} style={[ui.card, { width, borderRadius: corners }, highContrast && { borderWidth: 1, borderColor: color.faint }, lens && { boxShadow: color.glassShadow }, place]}>
            <GlassFill role="dialog" radius={corners} appear shown={shown} />
            <InsideGlassContext.Provider value={true}>
              <Animated.View style={[ui.held, { borderRadius: corners }, sized, held]}>
                <GestureDetector gesture={list}>
                  <Animated.ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={16} onContentSizeChange={measure} bounces={false} overScrollMode="never" scrollEnabled={cut}
                    showsVerticalScrollIndicator={cut} indicatorStyle={scheme === 'light' ? 'black' : 'white'} contentContainerStyle={{ paddingBottom: middle || insets.bottom >= keysFrom ? 0 : Math.max(0, insets.bottom - edge) }}>
                    <CardReveal.Provider value={reveal}>{children(first)}</CardReveal.Provider>
                  </Animated.ScrollView>
                </GestureDetector>
              </Animated.View>
            </InsideGlassContext.Provider>
            {middle ? null : <View pointerEvents="none" style={[ui.grabber, { backgroundColor: color.ink }]} />}
          </Animated.View>
        </GestureDetector>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  // Over the dock and the shade of the status bar, as the menus.
  over: { ...StyleSheet.absoluteFill, zIndex: 4 },
  foot: { alignItems: 'center', justifyContent: 'flex-end' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  card: { borderCurve: 'continuous' },
  // The glass has corners of its own, and a shadow that would be cut with them.
  held: { borderCurve: 'continuous', overflow: 'hidden' },
  grabber: { position: 'absolute', top: 8, alignSelf: 'center', width: 36, height: 4, borderRadius: 2, opacity: .28 },
});
