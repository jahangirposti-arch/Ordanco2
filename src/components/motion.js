import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, FadeIn, FadeInLeft, FadeInRight, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, motion, springs } from '../theme/tokens.js';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const screenEntry = FadeIn.duration(durations.fast);
const favoriteTransition = {
  transitionProperty: 'transform',
  transitionDuration: 145,
  transitionTimingFunction: motion.cssEaseOut,
};
const pulse = {
  animationName: { from: { opacity: .55 }, to: { opacity: 1 } },
  animationDuration: 850,
  animationTimingFunction: 'ease-in-out',
  animationIterationCount: 'infinite',
  animationDirection: 'alternate',
};
const backdropTransition = {
  transitionProperty: 'backgroundColor',
  transitionDuration: 180,
  transitionTimingFunction: motion.cssEaseOut,
};
const pressTiming = { duration: durations.press, easing: curves.easeOut };

/** Wall-clock time that refreshes while `active`, for countdowns such as the sleep timer. */
export function useClock(active, interval = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [active, interval]);
  return now;
}

/** Whether something has been going on for `delay` milliseconds without a break. What is over sooner is not worth saying. */
export function useLasting(active, delay) {
  const [lasted, setLasted] = useState(false);
  if (!active && lasted) setLasted(false);
  useEffect(() => {
    if (!active) return undefined;
    const timer = setTimeout(() => setLasted(true), delay);
    return () => clearTimeout(timer);
  }, [active, delay]);
  return active && lasted;
}

/**
 * Entrance for a recording that replaced the previous one. A swipe sets the direction for the very next
 * queue revision only; automatic changes and later skips simply fade in.
 */
export function useTrackEntrance(revision) {
  const { reduceMotion } = useFolioTheme();
  const [swipe, setSwipe] = useState({ revision: -1, delta: 0 });
  const mark = useCallback(delta => setSwipe({ revision, delta }), [revision]);
  const delta = swipe.revision === revision - 1 ? swipe.delta : 0;
  const entering = reduceMotion ? undefined
    : (delta > 0 ? FadeInRight : delta < 0 ? FadeInLeft : FadeIn).duration(durations.emphasis).easing(curves.easeOut);
  return [entering, mark];
}

/** A first-level screen fades in; it never slides, because tabs are peers. */
export function EnterScreen({ children }) {
  const { reduceMotion } = useFolioTheme();
  return <Animated.View entering={reduceMotion ? undefined : screenEntry}>{children}</Animated.View>;
}

/**
 * Feedback on press-in, commit on press-out: buttons and cover tiles shrink to 0.97 on the UI thread.
 * Full-width rows use opacity instead, because a scaling row reads as the whole screen squishing.
 */
export function PressableScale({ style, children, scaleTo = 0.97, disabled, onPressIn, onPressOut, ...props }) {
  const { reduceMotion } = useFolioTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable {...props} disabled={disabled} pressRetentionOffset={{ top: 12, bottom: 12, left: 12, right: 12 }}
      onPressIn={event => {
        if (!reduceMotion) scale.set(withTiming(scaleTo, pressTiming));
        onPressIn?.(event);
      }}
      onPressOut={event => {
        scale.set(reduceMotion ? 1 : withTiming(1, pressTiming));
        onPressOut?.(event);
      }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}

export function FavoriteIcon({ saved, tint, size = 22 }) {
  const { color, reduceMotion } = useFolioTheme();
  return (
    <Animated.View accessible={false}
      style={[{ transform: [{ scale: saved && !reduceMotion ? 1.1 : 1 }] }, !reduceMotion && favoriteTransition]}>
      {saved ? <FontAwesome name="heart" size={size} color={tint || color.accent} />
        : <Feather name="heart" size={size} color={tint || color.soft} />}
    </Animated.View>
  );
}

/**
 * The favourite of Now Playing: the heart beats once when the song is saved. Give it the song as `key`, so that a new
 * song that was already saved does not beat.
 */
export function BeatingFavorite(props) {
  const { reduceMotion } = useFolioTheme();
  const { saved } = props;
  const beat = useSharedValue(1);
  const before = useRef(saved);
  useEffect(() => {
    if (before.current === saved) return;
    before.current = saved;
    if (saved && !reduceMotion) beat.set(withSequence(withTiming(1.32, { duration: 110, easing: curves.easeOut }), withSpring(1, springs.snap)));
  }, [beat, reduceMotion, saved]);
  const beating = useAnimatedStyle(() => ({ transform: [{ scale: beat.get() }] }));
  return <Animated.View style={beating}><FavoriteIcon {...props} /></Animated.View>;
}

export function PulseSkeleton({ children, style }) {
  const { reduceMotion } = useFolioTheme();
  return <Animated.View accessible={false} style={[style, !reduceMotion && pulse]}>{children}</Animated.View>;
}

export function ThemeBackdrop({ backgroundColor, style }) {
  const { color, reduceMotion } = useFolioTheme();
  return (
    <Animated.View pointerEvents="none" accessible={false}
      style={[StyleSheet.absoluteFill, style, { backgroundColor: backgroundColor ?? color.paper }, !reduceMotion && backdropTransition]} />
  );
}

export function SwipeHandle({ direction, onSwipe, children }) {
  const { reduceMotion } = useFolioTheme();
  const offset = useSharedValue(0);
  const sign = direction === 'up' ? -1 : 1;
  const gesture = useMemo(() => Gesture.Pan().activeOffsetY(sign * 12).failOffsetX([-38, 38])
    .onBegin(() => { cancelAnimation(offset); })
    .onUpdate(event => {
      offset.set(reduceMotion ? 0 : sign * Math.min(18, Math.max(0, sign * event.translationY * .22)));
    })
    .onEnd((event, successful) => {
      if (successful && (event.translationY * sign > 36 || event.velocityY * sign > 520)) scheduleOnRN(onSwipe);
    })
    .onFinalize(event => {
      offset.set(reduceMotion ? 0 : withSpring(0, { ...springs.snap, duration: 300, velocity: event.velocityY * .22 }));
    }), [sign, reduceMotion, offset, onSwipe]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View collapsable={false} style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}

