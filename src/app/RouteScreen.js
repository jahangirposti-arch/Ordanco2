import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { measureCover } from '../components/coverLift.js';
import { impact } from '../components/haptics.js';
import { cardFrame } from '../playback/playerCard.js';
import { useFolioTheme } from '../theme/appearance.js';
import { springs } from '../theme/tokens.js';

// A browser measures the lists of a page as small as it is drawn, so there it only slides. Android and iOS measure them whole.
const growsFromCover = Platform.OS !== 'web';
// In a window as wide as a table nothing has to cross it: a page comes from a little to the side, as it shows.
const step = Platform.OS === 'web' ? 44 : null;
// A drag back starts this close to the edge of the screen.
const edgeWidth = 28;
// Critically damped: a page never goes past its place.
const arriving = { duration: 400, dampingRatio: 1 };
const leavingSpring = { duration: 340, dampingRatio: 1, overshootClamping: true };
// What is left of the way when the page can be taken off without it being seen.
const gone = .006;
// If the movement were ever cut short, the page still leaves.
const deadline = 1000;
const noDrag = { x: 0, y: 0, grabX: 0, grabY: 0 };

/**
 * A page pushed over another. It slides in from the right, follows the finger that drags it back from the edge of the
 * screen, and leaves the way it came. One that opens from a cover (`lift`, see coverLift) grows out of that cover instead,
 * as a card whose top is the cover itself, and goes back into it, wherever it is by then.
 *
 * Only transforms move it, on the UI thread, and never its opacity: glass under a view that fades is not drawn on iOS 26.
 * With Reduce Motion the page is just there. `onTop` is whether it is the page on screen; `handle` gives `leave()`, which
 * plays the way out and then calls `onBack`, or returns false when the page has to be taken off at once. `onLeaving` is
 * called as it sets off, for what goes with it (the colours of the dock).
 */
export function RouteScreen({ onBack, onLeaving = undefined, onTop = true, lift: tapped = undefined, handle = undefined, children }) {
  const lift = growsFromCover ? tapped : undefined;
  const { reduceMotion, color } = useFolioTheme();
  const { width, height } = useSafeAreaFrame();
  const screen = useMemo(() => ({ width, height }), [width, height]);
  // Decided as it opens: a page uncovered later, or drawn under another one, is already in its place.
  const [arrives] = useState(!reduceMotion && onTop);
  const open = useSharedValue(arrives ? 0 : 1);
  const tile = useSharedValue(arrives && lift ? lift.place : null);
  const offset = useSharedValue(0);
  const going = useSharedValue(false);
  // The finger let go past the point where the page leaves.
  const released = useSharedValue(false);
  const [leaving, setLeaving] = useState(false);
  const state = useRef({ leaving: false, left: false, late: undefined });

  useEffect(() => { if (arrives) open.set(withSpring(1, arriving)); }, [arrives, open]);
  useEffect(() => () => clearTimeout(state.current.late), []);

  const left = useCallback(() => {
    if (state.current.left) return;
    state.current.left = true;
    onBack();
  }, [onBack]);
  const leave = useCallback(() => {
    if (reduceMotion || state.current.leaving) return false;
    state.current.leaving = true;
    state.current.late = setTimeout(left, deadline);
    setLeaving(true);
    const go = place => {
      tile.set(place);
      if (place) offset.set(withSpring(0, leavingSpring));
      going.set(true);
      open.set(withSpring(0, leavingSpring));
      onLeaving?.();
    };
    // The cover may have moved, or gone, since the page was opened.
    if (lift) measureCover(lift.view, lift.place.radius, screen, go);
    else go(null);
    return true;
  }, [going, left, lift, offset, onLeaving, open, reduceMotion, screen, tile]);
  const dragOut = useCallback(() => {
    if (state.current.leaving) return;
    impact();
    if (!leave()) left();
  }, [leave, left]);
  useAnimatedReaction(() => released.get(), (now, before) => { if (now && !before) scheduleOnRN(dragOut); });
  useImperativeHandle(handle, () => ({ leave, isLeaving: () => state.current.leaving }), [leave]);
  // A page dragged off the screen has left as soon as its edge reaches the other side.
  useAnimatedReaction(() => going.get() && (open.get() < gone || (!tile.get() && offset.get() + width * (1 - open.get()) >= width - 1)), (over, before) => {
    if (over && !before) scheduleOnRN(left);
  });

  const gesture = useMemo(() => Gesture.Pan().hitSlop({ left: 0, width: edgeWidth }).activeOffsetX(12).failOffsetY([-14, 14])
    // Android lets touches from anywhere through the hit slop: a drag across a row must not leave the page.
    .onTouchesDown((event, manager) => {
      if (going.get() || event.allTouches[0].x > edgeWidth) manager.fail();
    })
    .onUpdate(event => { if (!going.get()) offset.set(Math.max(0, event.translationX)); })
    .onEnd(event => {
      if (going.get()) return;
      const complete = event.translationX > width * .33 || (event.velocityX > 650 && event.translationX > 24);
      if (complete) released.set(true);
      else offset.set(withSpring(0, { ...springs.snap, velocity: event.velocityX }));
    }), [going, offset, released, width]);

  const frame = useDerivedValue(() => {
    const place = tile.get();
    return place ? cardFrame(open.get(), noDrag, screen, place) : { left: (step ?? width) * (1 - open.get()), top: 0, scale: 1, lift: 0, radius: 0 };
  });
  // Two clips make the card, as in PlayerSheet: moving them apart shortens it without laying anything out.
  const foot = useAnimatedStyle(() => {
    const { left: x, top, scale, lift: clipped, radius } = frame.get();
    return { opacity: step === null ? 1 : Math.min(1, open.get()), borderRadius: radius,
      transform: [{ translateX: x + (reduceMotion ? 0 : offset.get()) }, { translateY: top }, { scale }, { translateY: -clipped }] };
  });
  const head = useAnimatedStyle(() => ({ borderRadius: frame.get().radius, transform: [{ translateY: frame.get().lift }] }));
  const shade = useAnimatedStyle(() => ({ opacity: (tile.get() ? .5 : .22) * open.get() * (1 - Math.min(1, offset.get() / width)) }));
  const cover = useAnimatedStyle(() => ({ opacity: tile.get() ? interpolate(open.get(), [.3, .8], [1, 0], 'clamp') : 0 }));

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.shade, shade]} />
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} pointerEvents={leaving ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, ui.clip, foot]}>
          <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, ui.clip, { backgroundColor: color.paper }, head]}>
            {children}
            {arrives && lift ? (
              <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                style={[ui.cover, { width, height: width }, cover]}>
                <View style={{ width: lift.place.width, transformOrigin: 'top left', transform: [{ scale: width / lift.place.width }] }}>{lift.cover}</View>
              </Animated.View>
            ) : null}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const ui = StyleSheet.create({
  shade: { backgroundColor: '#000000' },
  clip: { overflow: 'hidden', borderCurve: 'continuous', transformOrigin: 'top left' },
  cover: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
});
