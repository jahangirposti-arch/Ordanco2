import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, LayoutAnimationConfig, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { PageArrived } from '../components/arrival.js';
import { CoverFlight } from '../components/CoverFlight.js';
import { CoverBefore, CoverCopy } from '../components/coverCopy.js';
import { measureCover } from '../components/coverLift.js';
import { impact } from '../components/haptics.js';
import { cardFrame } from '../playback/playerCard.js';
import { useFolioTheme } from '../theme/appearance.js';
import { springs } from '../theme/tokens.js';

// A browser measures the lists of a page as small as it is drawn, so there only its cover comes from the tile (CoverFlight).
// Android and iOS measure them whole.
const growsFromCover = Platform.OS !== 'web';
// In a window as wide as a table nothing has to cross it: a page comes from a little to the side, as it shows.
const step = Platform.OS === 'web' ? 44 : null;
// Two pages that dissolve into each other there are two texts at once. The one that comes first covers the other with its paper, and
// then shows; the one that leaves goes the other way round. Both, in parts of the way.
const papered = [0, .35];
const written = [.32, .9];
// A drag back starts this close to the edge of the screen.
const edgeWidth = 28;
// The fastest it leaves, in widths of the screen per second.
const fastest = 12;
// What is left of the way when the page can be taken off without it being seen.
const gone = .006;
// How much of the way there has to be behind it for what is under its foot to be drawn: what is left cannot be told from its place.
const there = .985;
// If the movement were ever cut short, the page still leaves, and what is under its foot still comes.
const deadline = 1000;
// The cover a page comes out of takes some frames to be drawn on it, even when it is in memory: until then the page would be an empty one
// over the tile, and it stays out of sight. The time is told on the UI thread, as the other is busy with the rest of the page.
const drawing = 64;
const noDrag = { x: 0, y: 0, grabX: 0, grabY: 0 };

/**
 * A page pushed over another. It slides in from the right, follows the finger that drags it back from the edge of the
 * screen, and leaves the way it came. One that opens from a cover (`lift`, see coverLift) grows out of that cover instead,
 * as a card whose top is the cover itself, and goes back into it, wherever it is by then. In the window of a computer it shows
 * in its place while the cover alone makes that way.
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
  const flies = !growsFromCover && arrives && tapped?.square;
  const flight = useRef(/** @type {{ back: () => boolean } | null} */ (null));
  // Whether it comes and goes without moving to the side: its cover says where from.
  const inPlace = useSharedValue(Boolean(flies));
  const open = useSharedValue(arrives ? 0 : 1);
  const tile = useSharedValue(arrives && lift ? lift.place : null);
  const offset = useSharedValue(0);
  const going = useSharedValue(false);
  // The finger let go past the point where the page leaves.
  const released = useSharedValue(false);
  // How fast it was going then, in widths of the screen per second: it leaves at that speed.
  const thrown = useSharedValue(0);
  const [leaving, setLeaving] = useState(false);
  const [arrived, setArrived] = useState(false);
  const state = useRef({ leaving: false, left: false, late: undefined });

  useEffect(() => { if (arrives) open.set(lift ? withDelay(drawing, withSpring(1, springs.settle)) : withSpring(1, springs.settle)); }, [arrives, lift, open]);
  useEffect(() => () => clearTimeout(state.current.late), []);
  useAnimatedReaction(() => open.get() > there, (now, before) => { if (now && !before) scheduleOnRN(setArrived, true); });
  // One that is there from the start still shows first what fills the screen.
  useEffect(() => {
    const late = setTimeout(() => setArrived(true), arrives ? deadline : 0);
    return () => clearTimeout(late);
  }, [arrives]);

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
      if (place) offset.set(withSpring(0, springs.leave));
      going.set(true);
      open.set(withSpring(0, { ...springs.leave, velocity: -thrown.get() }));
      onLeaving?.();
    };
    // The cover may have moved, or gone, since the page was opened.
    if (lift) measureCover(lift.view, lift.place.radius, screen, go, lift.square);
    else {
      inPlace.set(Boolean(flight.current?.back()));
      go(null);
    }
    return true;
  }, [going, inPlace, left, lift, offset, onLeaving, open, reduceMotion, screen, thrown, tile]);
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
    .onEnd((event, successful) => {
      if (going.get()) return;
      const complete = successful && (event.translationX > width * .33 || (event.velocityX > 650 && event.translationX > 24));
      if (complete) {
        thrown.set(Math.min(fastest, Math.max(0, event.velocityX) / width));
        released.set(true);
      } else offset.set(withSpring(0, { ...springs.settle, velocity: event.velocityX, overshootClamping: true }));
    }), [going, offset, released, thrown, width]);

  const frame = useDerivedValue(() => {
    const place = tile.get();
    if (place) {
      const card = cardFrame(open.get(), noDrag, screen, place);
      return open.get() > 0 ? card : { ...card, left: width * 2 };
    }
    return { left: inPlace.get() ? 0 : (step ?? width) * (1 - open.get()), top: 0, scale: 1, lift: 0, radius: 0 };
  });
  // Two clips make the card, as in PlayerSheet: moving them apart shortens it without laying anything out.
  const foot = useAnimatedStyle(() => {
    const { left: x, top, scale, lift: clipped, radius } = frame.get();
    return { opacity: step === null ? 1 : interpolate(open.get(), written, [0, 1], 'clamp'), borderRadius: radius,
      transform: [{ translateX: x + (reduceMotion ? 0 : offset.get()) }, { translateY: top }, { scale }, { translateY: -clipped }] };
  });
  const head = useAnimatedStyle(() => ({ borderRadius: frame.get().radius, transform: [{ translateY: frame.get().lift }] }));
  // Under the finger that takes it away, only a shade: the page below is what is being uncovered.
  const shade = useAnimatedStyle(() => ({ opacity: step === null || offset.get() > 0 ? (tile.get() ? .5 : .22) * open.get() * (1 - Math.min(1, offset.get() / width))
    : interpolate(open.get(), papered, [0, 1], 'clamp') }));
  const cover = useAnimatedStyle(() => ({ opacity: tile.get() ? interpolate(open.get(), [.3, .8], [1, 0], 'clamp') : 0 }));

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, step === null ? ui.shade : { backgroundColor: color.paper }, shade]} />
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} pointerEvents={leaving ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, ui.clip, foot]}>
          <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, ui.clip, { backgroundColor: color.paper }, head]}>
            <CoverBefore.Provider value={arrives && lift?.square ? lift : null}>
              <PageArrived.Provider value={arrived}>
                {/* What there is in a page goes with it: a row that fades as it goes would keep the page there, without its pictures. */}
                {growsFromCover ? <LayoutAnimationConfig skipExiting><View collapsable={false} style={StyleSheet.absoluteFill}>{children}</View></LayoutAnimationConfig> : children}
              </PageArrived.Provider>
            </CoverBefore.Provider>
            {arrives && lift ? (
              <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                style={[ui.cover, { width, height: width }, cover]}>
                <View style={{ width: lift.place.width, transformOrigin: 'top left', transform: [{ scale: width / lift.place.width }] }}><CoverCopy.Provider value={true}>{lift.cover}</CoverCopy.Provider></View>
              </Animated.View>
            ) : null}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
      {flies ? <CoverFlight lift={tapped} handle={flight} /> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  shade: { backgroundColor: '#000000' },
  clip: { overflow: 'hidden', borderCurve: 'continuous', transformOrigin: 'top left' },
  cover: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
});
