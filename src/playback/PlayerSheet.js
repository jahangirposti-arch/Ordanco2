import React, { createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation, interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { impact } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, springs, touch, type } from '../theme/tokens.js';
import { cardFrame, coverFrame, dismisses, thrownVelocity, underCover } from './playerCard.js';

// How it opens and how it closes. Neither overshoots: past the screen the page would uncover its own edges, and past the mini player
// it would shake it.
const { settle: opening, leave: leavingSpring } = springs;
// The last hundredths of a spring cannot be seen: the player is gone before them, and the app answers sooner.
const gone = .03;
// If the movement were ever cut short, the player still closes.
const deadline = 1000;
// Where the cover in the page has to be for the one that flies to cover it: a shared value, null when none flies.
const Landing = createContext(/** @type {{ get: () => { x: number, y: number, scale: number } | null } | null} */ (null));

/**
 * Holds the cover at rest in a page of the player, centred on the frame `flight` gives. It travels with the one that flies to
 * the mini player, right under it, so that one becomes the other without two of them being seen. `idle` is for one that is out of
 * sight under something else: on Windows "box-none" gives its children the pointer back even inside of a view that has none.
 */
export function LandingCover({ style, idle = false, children }) {
  const landing = useContext(Landing);
  const travelling = useAnimatedStyle(() => {
    const at = landing?.get();
    return { transform: [{ translateX: at?.x ?? 0 }, { translateY: at?.y ?? 0 }, { scale: at?.scale ?? 1 }] };
  });
  return <Animated.View pointerEvents={idle ? 'none' : 'box-none'} style={[style, travelling]}>{children}</Animated.View>;
}

/**
 * "En reproducción" as a card that comes out of the mini player and goes back into it. Dragged down from anywhere on the
 * page it follows the finger, with the app behind; let go, it returns or keeps the speed of the throw into the mini
 * player, whose frame it takes while its cover flies to the small one. Everything runs on the UI thread and can be
 * caught half way. With Reduce Motion it still follows the finger, and then fades.
 *
 * `locate(done)` says where the mini player is now (see `cardFrame`; null when there is none) and `origin` where it was
 * when the player was opened. `onOpened` is told once the card is all of the screen. `closing` sends it back; `onLeaving` tells that the finger did. `pull` (a shared
 * value) is how far it has been dragged. A drag counts from the top down to `handle`, and under a list only once that is
 * at its top: `scroll` has its native gesture and its offset. `flight` is the cover that flies: `size`, and where it is,
 * as a rectangle (`from`) or a view to measure (`view`), of which it only fills `rest` (1 is all of it).
 */
export function PlayerSheet({ origin, locate, closing, onOpened, onLeaving, onClosed, pull, handle, scroll, flight, children }) {
  const { color, reduceMotion: still } = useFolioTheme();
  const { width, height } = useSafeAreaFrame();
  const screen = useMemo(() => ({ width, height }), [width, height]);
  const [page, setPage] = useState(null);
  const open = useSharedValue(still ? 1 : 0);
  const leaving = useSharedValue(0);
  const dock = useSharedValue(origin);
  const pullX = useSharedValue(0);
  const start = useSharedValue({ x: 0, y: 0, grabX: 0, grabY: 0 });
  const from = useSharedValue(flight?.from ?? null);

  // The frame of the cover in the page, in the page's own points: the card can be anywhere meanwhile.
  const { view, from: fixed, radius: coverRadius = 0, size: coverSize = 0, rest = 1, track } = flight ?? {};
  const findCover = useCallback(() => {
    if (fixed) { from.set(fixed); return; }
    if (!view || !page) { from.set(null); return; }
    view.measureLayout(page, (x, y, size) => {
      const inset = size * (1 - rest) / 2;
      from.set(size > 0 ? { x: x + inset, y: y + inset, size: size * rest, radius: coverRadius * rest } : null);
    }, () => from.set(null));
  }, [coverRadius, fixed, from, page, rest, view]);
  useLayoutEffect(findCover, [findCover]);

  const enter = useEffectEvent(() => {
    leaving.set(0);
    if (still) onOpened();
    open.set(still ? 1 : withSpring(1, opening, whole => { if (whole) scheduleOnRN(onOpened); }));
  });
  const leave = useEffectEvent(isCurrent => {
    // The finger may have already sent it off.
    if (leaving.get() === 1) return;
    findCover();
    locate(place => {
      if (!isCurrent()) return;
      dock.set(place);
      leaving.set(1);
      open.set(still ? withTiming(0, { duration: durations.fast }) : withSpring(0, leavingSpring));
    });
  });
  const finish = useEffectEvent(() => onClosed());
  useEffect(() => {
    if (!closing) { enter(); return undefined; }
    let current = true;
    leave(() => current);
    const late = setTimeout(() => finish(), deadline);
    return () => { current = false; clearTimeout(late); };
  }, [closing]);
  useAnimatedReaction(() => leaving.get() === 1 && open.get() < gone, (left, before) => {
    if (left && !before) scheduleOnRN(onClosed);
  });

  const { gesture: list, offset } = scroll;
  const gesture = useMemo(() => {
    const taken = () => {
      findCover();
      locate(place => dock.set(place));
    };
    const sent = () => {
      impact();
      onLeaving();
    };
    return Gesture.Pan().maxPointers(1).activeOffsetY(12).failOffsetX([-22, 22]).simultaneousWithExternalGesture(list)
      .onTouchesDown((event, manager) => {
        if (leaving.get() || event.allTouches[0].y > handle) manager.fail();
      })
      .onStart(event => {
        // From where the finger is now, so that the page does not jump; a list above its top is scrolled first.
        // Caught on its way back up, it stays where it is, and goes on being held by the point it was taken by.
        const down = Math.max(0, pull.get());
        const { grabX, grabY } = start.get();
        start.set({ x: event.translationX - (down ? pullX.get() : 0), y: event.translationY + Math.max(0, offset.get()) - down,
          grabX: down ? grabX : event.x, grabY: down ? grabY : event.y });
        cancelAnimation(pull);
        cancelAnimation(pullX);
        scheduleOnRN(taken);
      })
      .onUpdate(event => {
        if (leaving.get()) return;
        pull.set(event.translationY - start.get().y);
        pullX.set(event.translationX - start.get().x);
      })
      .onEnd((event, completed) => {
        if (leaving.get()) return;
        if (completed && dismisses(pull.get(), event.velocityY, height)) {
          const velocity = thrownVelocity(event.velocityY, pull.get(), dock.get(), screen);
          leaving.set(1);
          open.set(still ? withTiming(0, { duration: durations.fast }) : withSpring(0, { ...leavingSpring, velocity }));
          scheduleOnRN(sent);
          return;
        }
        pull.set(withSpring(0, { ...springs.settle, velocity: pull.get() > 0 ? event.velocityY : 0 }));
        pullX.set(withSpring(0, { ...springs.settle, velocity: event.velocityX }));
      });
  }, [dock, findCover, handle, height, leaving, list, locate, offset, onLeaving, open, pull, pullX, screen, start, still]);

  const frame = useDerivedValue(() => {
    const { grabX, grabY } = start.get();
    return cardFrame(still ? 1 : open.get(), { x: pullX.get(), y: pull.get(), grabX, grabY }, screen, dock.get());
  });
  // Two clips make the card: the outer one ends it at its foot and the inner one gives it its top corners. Moving them
  // apart shortens the card without laying anything out.
  const foot = useAnimatedStyle(() => {
    const { left, top, scale, lift, radius } = frame.get();
    // It melts into the mini player under it. Only on the way out: glass that starts under a clear view is never drawn.
    const opacity = still ? open.get() : leaving.get() && dock.get() ? interpolate(open.get(), [gone, .2], [0, 1], 'clamp') : 1;
    return { opacity, borderRadius: radius, transform: [{ translateX: left }, { translateY: top }, { scale }, { translateY: -lift }] };
  });
  const head = useAnimatedStyle(() => ({ borderRadius: frame.get().radius, transform: [{ translateY: frame.get().lift }] }));
  const shade = useAnimatedStyle(() => ({ opacity: .5 * open.get() * (1 - Math.min(1, Math.max(0, pull.get()) / height)) }));
  // Near the mini player the page is only its colour, with the cover over it.
  const tone = useAnimatedStyle(() => ({ opacity: still || !dock.get() ? 0 : interpolate(open.get(), [.55, .93], [1, 0], 'clamp') }));
  const landing = useDerivedValue(() => {
    const place = from.get();
    const end = dock.get();
    return still || !place || !end ? null : underCover(coverFrame(open.get(), place, screen, end), place);
  });
  const flying = useAnimatedStyle(() => {
    const place = from.get();
    const end = dock.get();
    if (still || !place || !end || coverSize <= 0) return { opacity: 0 };
    const drawn = place.size / coverSize;
    const at = coverFrame(open.get(), place, screen, end);
    return {
      opacity: interpolate(open.get(), [.86, .99], [1, 0], 'clamp'), borderRadius: at.radius / drawn,
      transform: [{ translateX: at.x }, { translateY: at.y }, { scale: at.scale * drawn }],
    };
  });

  return (
    <View style={ui.fill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.shade, shade]} />
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} pointerEvents={closing ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, ui.clip, foot]}>
          <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, ui.clip, head]}>
            <View ref={setPage} collapsable={false} style={ui.fill}><Landing.Provider value={landing}>{children}</Landing.Provider></View>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.paper }, tone]} />
            {track ? <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              style={[ui.cover, { width: coverSize, height: coverSize }, flying]}>
              <Artwork track={track} size={coverSize} radius={0} highResolution />
            </Animated.View> : null}
            {track && !still ? <DockTitle track={track} open={open} dock={dock} screen={screen} /> : null}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/**
 * The song's name where the mini player writes it, for the card to leave with it and to arrive with it: the bar becomes the
 * player instead of being covered by it. The type follows the mini player's own sizes (PlaybackDock), known by its cover.
 */
function DockTitle({ track, open, dock, screen }) {
  const { color } = useFolioTheme();
  const [place, setPlace] = useState(null);
  useAnimatedReaction(() => dock.get(), (now, before) => { if (now !== before) scheduleOnRN(setPlace, now); });
  const shown = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), [0, .1], [1, 0], 'clamp') }));
  if (!place) return null;
  const rest = place.width / screen.width;
  const { cover } = place;
  const slim = cover.size < 30;
  const [title, artist] = cover.size < 35 ? [ui.dockTitle, ui.dockArtist] : [ui.barTitle, ui.barArtist];
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[ui.dockSong, { left: (cover.x - place.x + cover.size + 14) / rest, top: 0, height: place.height, width: Math.max(0, place.width - cover.size - (slim ? 62 : 176)),
        transform: [{ scale: 1 / rest }] }, shown]}>
      <Text numberOfLines={1} style={[title, { color: color.ink }]}>{splitTitle(track.title).name}</Text>
      {slim ? null : <Text numberOfLines={1} style={[artist, { color: color.soft }]}>{track.artist}</Text>}
    </Animated.View>
  );
}

/**
 * The bar at the top of the player: what one takes to drag it down. Touched, it closes it; it stretches as it is pulled.
 * `short` leaves the row right under it free.
 */
export function Grabber({ pull, onPress, short = false }) {
  const { color, styles } = useFolioTheme();
  const held = useAnimatedStyle(() => {
    const amount = Math.min(1, Math.max(0, pull.get()) / 60);
    return { opacity: .55 + amount * .4, transform: [{ scaleX: 1 + amount * .3 }] };
  });
  return (
    <View pointerEvents="box-none" style={ui.grabberRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar reproductor" accessibilityHint="También puedes deslizar hacia abajo"
        onPress={onPress} style={({ pressed }) => [ui.grabberTouch, short && ui.grabberShort, pressed && styles.pressed]}>
        <Animated.View style={[ui.grabber, { backgroundColor: color.ink }, held]} />
      </Pressable>
    </View>
  );
}

const ui = StyleSheet.create({
  fill: { flex: 1 },
  shade: { backgroundColor: '#000000' },
  clip: { overflow: 'hidden', borderCurve: 'continuous', transformOrigin: 'top left' },
  cover: { position: 'absolute', top: 0, left: 0, overflow: 'hidden', transformOrigin: 'top left' },
  grabberRow: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  grabberTouch: { width: 120, height: touch.min, alignItems: 'center', paddingTop: 8 },
  grabberShort: { height: 20 },
  grabber: { width: 38, height: 5, borderRadius: 3 },
  dockSong: { position: 'absolute', justifyContent: 'center', transformOrigin: 'top left' },
  dockTitle: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: type.headline.letterSpacing },
  dockArtist: { fontSize: 14, lineHeight: 18 },
  barTitle: { ...type.headline, fontWeight: '700' },
  barArtist: { ...type.subhead, lineHeight: 18, fontWeight: '400' },
});
