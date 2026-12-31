import React, { createContext, use, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHandlers } from '../app/useHandlers.js';
import { useKeyboardOpen } from '../app/useKeyboardOpen.js';
import { dismisses } from '../playback/playerCard.js';
import { GlassFill, InsideGlassContext, useFolioTheme, useGlassTier, useSeeingGlass } from '../theme/appearance.js';
import { curves, durations, springs } from '../theme/tokens.js';
import { useOver } from './overlaid.js';

const radius = 34;
// How far it is from the edges of the screen (styles.sheet).
const edge = 8;
const widest = 720;
// A low one asks for as long a pull as one this tall: a finger that only rested on it does not close it.
const firm = 360;
// What a list leaves free at its end. A bar with gestures is only a line over the sheet; one with keys has the foot of the screen for itself.
const end = 20;
const keysFrom = 40;

/** @type {(() => void) | null} */
let dismiss = null;

/** One step back in the sheet, if there is one open: the way back inside the player asks here first. */
export function closeSheet() {
  if (!dismiss) return false;
  dismiss();
  return true;
}

/**
 * What takes the sheet down with the finger: the gesture, how far what it holds has been scrolled, how tall its head is, and what a screen
 * reader starts from.
 * @type {import('react').Context<{ drag: any, offset: import('react-native-reanimated').SharedValue<number>, head: import('react-native-reanimated').SharedValue<number>, first: import('react').RefObject<any> } | null>}
 */
const Grip = createContext(/** @type {any} */ (null));

/** The head of a sheet, which stays while the rest is scrolled: the finger takes the sheet by it at any time. */
export function SheetHead({ children }) {
  const { styles } = useFolioTheme();
  const { head, first } = /** @type {any} */ (use(Grip));
  const measure = ({ nativeEvent: { layout } }) => { head.set(layout.height); };
  return <View ref={first} collapsable={false} onLayout={measure}><View style={styles.sheetHandle} />{children}</View>;
}

/**
 * What is scrolled in a sheet. It moves first, and once it is at its top the finger takes the sheet down with it. Anywhere else it is an
 * ordinary ScrollView.
 * @param {import('react-native').ScrollViewProps & { ref?: any }} props
 */
export function SheetScroll({ ref, onScroll, ...props }) {
  const grip = use(Grip);
  const { scrolled } = useHandlers({ scrolled: event => {
    grip?.offset.set(event.nativeEvent.contentOffset.y);
    onScroll?.(event);
  } });
  // A list that takes the place of another one starts at its top.
  const offset = grip?.offset;
  useEffect(() => { offset?.set(0); }, [offset]);
  const drag = grip?.drag;
  const native = useMemo(() => (drag ? Gesture.Native().simultaneousWithExternalGesture(drag) : null), [drag]);
  if (!native) return <ScrollView ref={ref} {...props} onScroll={onScroll} />;
  return (
    <GestureDetector gesture={native}>
      <ScrollView ref={ref} {...props} onScroll={scrolled} scrollEventThrottle={16} bounces={false} overScrollMode="never" />
    </GestureDetector>
  );
}

/** How much a list in a sheet leaves free at its end, for its last row to be clear of the edge of the screen. */
export function useSheetEnd() {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  return keyboardOpen || insets.bottom >= keysFrom ? end : Math.max(end, insets.bottom + 4);
}

/**
 * A sheet of glass at the foot of the screen, for a form or a list. As the menus (GlassMenu.js) and the card of a song (GlassCard.js), it is
 * drawn in the page and not in a window of its own, so that its glass has the page behind to show: the sheet of iOS is opaque, and Android
 * does not see out of a window. It is as tall as what it holds or, being `tall`, most of the screen. The finger takes it down by its head
 * (SheetHead) or by what it holds (SheetScroll).
 *
 * It goes when it is no longer `open`. A press outside of it or the way back ask for that (`onLeft`), the latter only when there is no step
 * to go `back` to. `onClosed` is told once it is out of sight.
 * @param {{ open: boolean, tall?: boolean, back?: () => void, onLeft: () => void, onClosed: () => void, children: React.ReactNode }} props
 */
export function GlassSheet({ open, tall = false, back, onLeft, onClosed, children }) {
  const { color, styles, reduceMotion: still, highContrast } = useFolioTheme();
  const seeing = useSeeingGlass();
  const lens = useGlassTier() === 'lens';
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Over the keyboard there is no bar to keep clear of, and Android may count the keyboard itself as one.
  const keyboardOpen = useKeyboardOpen();
  const foot = edge + (!keyboardOpen && insets.bottom >= keysFrom ? insets.bottom : 0);
  const shown = useSharedValue(0);
  const pull = useSharedValue(0);
  const height = useSharedValue(screen.height);
  const start = useSharedValue(0);
  const offset = useSharedValue(0);
  const head = useSharedValue(0);
  const first = useRef(null);
  const known = useRef(false);
  const here = useRef(true);
  const [away, setAway] = useState(false);
  useOver(!away);

  const { leave, gone, step, ask, measure } = useHandlers({
    // Another one may have taken its place while it went.
    gone: () => { if (here.current) onClosed(); },
    leave: () => {
      setAway(true);
      dismiss = null;
      Keyboard.dismiss();
      shown.set(withTiming(0, { duration: still ? durations.fast : durations.emphasis, easing: curves.easeOut }, () => { scheduleOnRN(gone); }));
    },
    step: () => (back ? back() : onLeft()),
    ask: () => onLeft(),
    // It comes once it knows how tall it is.
    measure: ({ nativeEvent: { layout } }) => {
      height.set(layout.height);
      if (known.current) return;
      known.current = true;
      shown.set(still ? withTiming(1, { duration: durations.fast }) : withSpring(1, springs.panel));
    },
  });

  useEffect(() => { if (!open) leave(); }, [leave, open]);
  useEffect(() => {
    here.current = true;
    dismiss = step;
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => {
      if (dismiss !== step) return false;
      step();
      return true;
    });
    const focus = setTimeout(() => { if (first.current) AccessibilityInfo.sendAccessibilityEvent?.(first.current, 'focus'); }, 360);
    return () => {
      here.current = false;
      pressed.remove();
      clearTimeout(focus);
      if (dismiss === step) dismiss = null;
    };
  }, [step]);

  const drag = useMemo(() => Gesture.Pan().maxPointers(1).activeOffsetY(10).failOffsetX([-32, 32])
    .onStart(event => {
      // What it holds is scrolled up to its top first, unless the sheet was taken by its head.
      const scrolled = event.y - event.translationY <= head.get() ? 0 : Math.max(0, offset.get());
      start.set(event.translationY + scrolled - pull.get());
      cancelAnimation(pull);
    })
    .onUpdate(event => { pull.set(Math.max(0, event.translationY - start.get())); })
    .onEnd((event, completed) => {
      if (completed && dismisses(pull.get(), event.velocityY, Math.max(firm, height.get()))) scheduleOnRN(ask);
      else pull.set(withSpring(0, { ...springs.settle, velocity: event.velocityY }));
    }), [ask, head, height, offset, pull, start]);
  const grip = useMemo(() => ({ drag, offset, head, first }), [drag, head, offset]);

  const shade = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.get()) * (1 - Math.min(1, pull.get() / Math.max(1, height.get()))) }));
  // With less motion it fades in its place. Glass that looks at the screen by itself never does: only what it holds (useSeeingGlass).
  const place = useAnimatedStyle(() => ({
    opacity: still && !seeing ? shown.get() : 1,
    transform: [{ translateY: (still ? 0 : (1 - shown.get()) * (height.get() + edge * 3)) + pull.get() }],
  }));
  const held = useAnimatedStyle(() => ({ opacity: still && seeing ? shown.get() : 1 }));

  return (
    <View pointerEvents={away ? 'none' : 'auto'} style={ui.over} accessibilityViewIsModal={!away} onAccessibilityEscape={step}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }, shade]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={ask} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={ui.foot}>
        <GestureDetector gesture={drag}>
          <Animated.View collapsable={false} onLayout={measure} style={[styles.sheet, ui.sheet, screen.width > widest && ui.wide,
            { marginBottom: foot, height: tall ? '86%' : undefined, minHeight: screen.height < 520 ? 170 : 240 },
            highContrast && { borderWidth: 1, borderColor: color.faint }, lens && { boxShadow: color.glassShadow }, place]}>
            <GlassFill role="dialog" radius={radius} />
            <InsideGlassContext.Provider value={true}><Grip.Provider value={grip}>
              <Animated.View style={[ui.held, tall && ui.whole, held]}>{children}</Animated.View>
            </Grip.Provider></InsideGlassContext.Provider>
          </Animated.View>
        </GestureDetector>
      </KeyboardAvoidingView>
    </View>
  );
}

const ui = StyleSheet.create({
  // Over the dock, the shade of the status bar and Descubrir, which songs are added to a playlist from.
  over: { ...StyleSheet.absoluteFill, zIndex: 8 },
  foot: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', borderRadius: radius, borderCurve: 'continuous' },
  // Wider than a sheet grows, the screen has it in the middle.
  wide: { alignSelf: 'center', width: widest },
  // The glass has corners of its own, and a shadow that would be cut with these.
  held: { flexShrink: 1, borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden' },
  whole: { flex: 1 },
});
